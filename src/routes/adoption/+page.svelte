<script lang="ts">
    import type { AgreementDetailsV2 } from "$lib/firebase/types/agreementDetailsV2";
    import {
        createDefaultAgreementDetails,
        type AgreementForm,
        createDefaultChain,
        createDefaultAccount,
        createDefaultContact,
        generateAgreementJSON,
        generateAgreementTuple,
        isAgreementUri,
        v3AgreementPdf,
    } from "$lib/firebase/agreementDetailsV2Utils";
    import { v3Deployments } from "$lib/contracts/config";
    import { connectWallet, deployAgreement, unsupportedScopeChains } from "$lib/contracts/factory";
    import type { Address } from "viem";
    import type { WalletState } from "@web3-onboard/core";
    import { SafeHarborV2Parser } from "$lib/parser/SafeHarborV2Parser";

    let agreementDetails: AgreementForm = $state(createDefaultAgreementDetails());
    let ownerAddress = $state<Address | undefined>(undefined);

    let output = $state("");
    const addressFormats: Partial<Record<string, (address: string) => boolean>> = {
        eip155: address => /^0x[0-9a-fA-F]{40}$/.test(address),
        sui: address => /^0x[0-9a-fA-F]{64}$/.test(address),
        solana: isSolanaAddress,
    };
    let outputType = $state<"json" | "tuple" | "">("");

    let wallet = $state<WalletState | null>(null);
    let isConnecting = $state(false);
    let isDeploying = $state(false);
    let networkId = $state<number>(v3Deployments[0].chain.id);
    const deployment = $derived(v3Deployments.find(item => item.chain.id === networkId)!);
    let agreementAddress = $state<Address | null>(null);
    let deployedRegistry = $state<Address | null>(null);
    let checkingValidator = $state(false);
    let exportNotice = $state("");
    let scopeError = $state("");
    const caip2Pattern = /[a-z0-9\-]{3,8}:[a-zA-Z0-9_\-]{1,32}/;
    let deploymentHash = $state<string | null>(null);
    let deploymentError = $state<string | null>(null);
    let walletError = $state<string | null>(null);

    let showImportModal = $state(false);
    let importText = $state("");
    let importError = $state<string | null>(null);
    let importedAgreement = $state<AgreementForm | null>(null);

    let formElement: HTMLFormElement;

    let customErrors = $state({
        retainable: "",
        cap: "",
        owner: "",
    });

    function openImportModal() {
        showImportModal = true;
        importText = "";
        importError = null;
    }

    function closeImportModal() {
        showImportModal = false;
        importText = "";
        importError = null;
        importedAgreement = null;
    }

    function isSolanaAddress(address: string) {
        if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address)) return false;
        const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
        let value = 0n;
        for (const char of address) value = value * 58n + BigInt(alphabet.indexOf(char));
        const leadingZeroes = address.match(/^1+/)?.[0].length ?? 0;
        const bytes = value === 0n ? 0 : Math.ceil(value.toString(16).length / 2);
        return leadingZeroes + bytes === 32;
    }

    function handleImport() {
        importError = null;

        if (!importText.trim()) {
            importError = "Please paste your document content";
            return;
        }

        const parseResult = SafeHarborV2Parser.parse(importText);
        importedAgreement = parseResult.data ?? null;
        if (!importedAgreement) importError = parseResult.errors.join(", ") || "Failed to parse document";
    }

    function applyImport() {
        if (!importedAgreement) return;
        agreementDetails = importedAgreement;
        output = "";
        exportNotice = "";
        scopeError = "";
        closeImportModal();
        formElement?.classList.remove("was-validated");
        customErrors = { retainable: "", cap: "", owner: "" };
    }

    async function handleFormSubmit(event: SubmitEvent) {
        event.preventDefault();

        if (checkingValidator || isDeploying) return;
        scopeError = "";
        exportNotice = "";
        output = "";
        formElement.classList.add("was-validated");
        const formValid = validateCustomRules();
        if (!formElement.checkValidity() || !formValid) {
            return;
        }

        const { bountyPercentage, bountyCapUSD } = agreementDetails.bountyTerms;
        if (bountyPercentage === undefined || bountyCapUSD === undefined) return;
        const details: AgreementDetailsV2 = {
            ...agreementDetails,
            bountyTerms: { ...agreementDetails.bountyTerms, bountyPercentage, bountyCapUSD },
        };

        const submitter = event.submitter as HTMLButtonElement;
        const action = submitter?.dataset.action;
        const uncheckedChains = details.chains.filter(chain =>
            !addressFormats[chain.caip2ChainId.trim().split(":")[0]]
        ).map(chain => chain.caip2ChainId);
        const recoveryAddresses = details.chains.map(chain =>
            `${chain.caip2ChainId}: ${chain.assetRecoveryAddress.trim()}`).join("\n");
        if (action !== "deploy" && uncheckedChains.length && !window.confirm(
            `Confirm address formats for ${uncheckedChains.join(", ")} against the approved agreement.\n\nRecovery addresses\n${recoveryAddresses}`
        )) return;

        if (action === "deploy") {
            const owner = ownerAddress || wallet?.accounts[0]?.address;
            if (!owner || /^0x0{40}$/i.test(owner)) {
                scopeError = "Provide a nonzero owner address or connect an account.";
                return;
            }
            const uncheckedNotice = uncheckedChains.length ? `\nVerify address formats for ${uncheckedChains.join(", ")} manually.\n` : "";
            if (!window.confirm(
                `Review agreement creation on ${deployment.chain.name}.\n\nOwner: ${owner}\nApproved agreement URI: ${details.agreementURI.trim()}\n\nRecovery addresses\n${recoveryAddresses}${uncheckedNotice}\n\nContinue to wallet signing?`
            )) return;
            await handleDeployContract(details, owner);
        } else if (action === "json" || action === "tuple") {
            const chainIds = agreementDetails.chains.map(chain => chain.caip2ChainId.trim());
            const config = action === "json" ? generateAgreementJSON(details) : generateAgreementTuple(details);
            const target = deployment;
            checkingValidator = true;

            try {
                const unsupported = await unsupportedScopeChains(target, chainIds);
                if (unsupported.length) {
                    scopeError = `The ${target.chain.name} V3 ChainValidator does not accept ${unsupported.join(", ")}.`;
                    return;
                }
                exportNotice = `Scope accepted by the ${target.chain.name} V3 ChainValidator.`;
            } catch {
                exportNotice = `Could not reach the ${target.chain.name} ChainValidator. Verify scope against that validator before deployment.`;
            } finally {
                checkingValidator = false;
            }

            output = config;
            outputType = action;
        }
    }

    async function handleConnectWallet() {
        isConnecting = true;
        walletError = null;
        try {
            wallet = await connectWallet();
        } catch (error: any) {
            walletError = error.message;
        } finally {
            isConnecting = false;
        }
    }

    async function handleDeployContract(details: AgreementDetailsV2, owner: Address) {
        isDeploying = true;
        deploymentHash = null;
        agreementAddress = null;
        deployedRegistry = null;
        deploymentError = null;

        if (!wallet) {
            walletError = "Please connect your wallet first.";
            isDeploying = false;
            return;
        }

        try {
            const target = deployment;
            const result = await deployAgreement(wallet, target, details, owner);
            deploymentHash = result.hash;
            agreementAddress = result.agreementAddress;
            deployedRegistry = target.registry;
        } catch (error: any) {
            deploymentError = error.message;
        } finally {
            isDeploying = false;
        }
    }

    function validateCustomRules(): boolean {
        customErrors = {
            retainable: "",
            cap: "",
            owner: "",
        };

        const maxCap = agreementDetails.bountyTerms.aggregateBountyCapUSD;
        const cap = agreementDetails.bountyTerms.bountyCapUSD;
        const retainable = agreementDetails.bountyTerms.retainable;

        let isValid = true;

        if (maxCap && maxCap > 0) {
            if (retainable) {
                console.warn("Retainable is set to 'Yes' but Max Cap is defined.");
                customErrors.retainable = "When Max Cap is set, Retainable must be 'No'.";
                isValid = false;
            }
            if (cap && cap > maxCap) {
                console.warn("Cap is greater than or equal to Max Cap.");
                customErrors.cap = "Cap must be <= Max Cap.";
                isValid = false;
            }
        }

        if (ownerAddress && !/^0x[a-fA-F0-9]{40}$/.test(ownerAddress)) {
            console.warn("Invalid owner address format.");
            customErrors.owner = "Owner address must be a valid Ethereum address (0x followed by 40 hex characters).";
            isValid = false;
        }

        const chainIds = agreementDetails.chains.map(chain => chain.caip2ChainId.trim());
        const hasEmptyScope = agreementDetails.chains.some(chain =>
            !chain.assetRecoveryAddress.trim() || !chain.accounts.length || chain.accounts.some(account => !account.address.trim())
        );
        if (!agreementDetails.name.trim() || !agreementDetails.agreementURI.trim() ||
            !agreementDetails.contact.length || agreementDetails.contact.some(contact => !contact.name.trim() || !contact.contact.trim()) ||
            !chainIds.length || hasEmptyScope) {
            scopeError = "Provide a protocol name, document URI, contact, and at least one chain with a recovery address and scope account.";
            return false;
        }
        if (!isAgreementUri(agreementDetails.agreementURI)) {
            scopeError = "Enter a valid agreement document URI.";
            return false;
        }
        for (const chain of agreementDetails.chains) {
            const id = chain.caip2ChainId.trim();
            const format = addressFormats[id.split(":")[0]];
            if (format && ![chain.assetRecoveryAddress, ...chain.accounts.map(account => account.address)]
                .every(address => format(address.trim()) && !/^0x0+$/i.test(address.trim()))) {
                scopeError = `Enter valid nonzero recovery and scope addresses for ${id}.`;
                return false;
            }
        }
        if (new Set(chainIds).size !== chainIds.length) {
            scopeError = "Enter each CAIP-2 chain ID once.";
            isValid = false;
        }

        return isValid;
    }

    function addChain(e: MouseEvent) {
        e.preventDefault();
        e.stopPropagation();
        agreementDetails.chains = [...agreementDetails.chains, createDefaultChain()];
    }

    function removeChain(index: number) {
        if (agreementDetails.chains.length <= 1) return;
        agreementDetails.chains = agreementDetails.chains.filter((_, i) => i !== index);
    }

    function addAccount(e: MouseEvent, chainIndex: number) {
        e.preventDefault();
        e.stopPropagation();
        agreementDetails.chains[chainIndex].accounts = [
            ...agreementDetails.chains[chainIndex].accounts,
            createDefaultAccount(),
        ];
    }

    function removeAccount(chainIndex: number, accountIndex: number) {
        if (agreementDetails.chains[chainIndex]?.accounts.length <= 1) return;
        agreementDetails.chains[chainIndex].accounts = agreementDetails.chains[chainIndex].accounts.filter(
            (_, i) => i !== accountIndex,
        );
    }

    function addContact(e: MouseEvent) {
        e.preventDefault();
        e.stopPropagation();
        agreementDetails.contact = [...agreementDetails.contact, createDefaultContact()];
    }

    function removeContact(index: number) {
        if (agreementDetails.contact.length <= 1) return;
        agreementDetails.contact = agreementDetails.contact.filter((_, i) => i !== index);
    }
</script>

<svelte:head>
    <title>Safe Harbor Adoption</title>
</svelte:head>

<div class="pt-4 mt-2"></div>

<div class="hero mt-6 mb-4 py-5">
    <div class="container d-flex flex-column align-items-center text-center">
        <h2 class="mb-4">Safe Harbor Adoption Generator</h2>
    </div>
</div>

<div class="container mb-5">
    <p class="mb-0">
        This tool facilitates adoption of the <strong>SEAL Whitehat Safe Harbor Agreement</strong> by generating the
        required configuration and providing flexible deployment options. You can create a V3 agreement on-chain
        through this interface, or generate structured tuple/JSON output for subsequent deployment using Foundry scripts
        or alternative deployment frameworks. For comprehensive guidance, please follow the
        <a
            href="https://frameworks.securityalliance.org/safe-harbor/self-adoption-guide"
            target="_blank"
            rel="noopener noreferrer">self-adoption guide</a
        >.
    </p>
    <div class="text-center">
        <button type="button" class="btn btn-outline-primary" onclick={openImportModal}> Import from Document </button>
    </div>
</div>

<div class="info container p-4 mb-6 rounded">
    <form bind:this={formElement} onsubmit={handleFormSubmit} novalidate>

        <div class="row mb-4">
            <div class="col-12">
                <h4 class="mb-4">Protocol Details</h4>
                <div class="row">
                    <div class="col-12 col-md-6">
                        <label for="protocolName" class="form-label">Protocol Name</label>
                        <input
                            type="text"
                            class="form-control font-monospace"
                            id="protocolName"
                            bind:value={agreementDetails.name}
                            placeholder="Enter protocol name"
                            required
                            minlength="1"
                            maxlength="100"
                        />
                    </div>
                    <div class="col-12 col-md-6">
                        <label for="ownerAddress" class="form-label">Owner Address</label>
                        <input
                            type="text"
                            class="form-control font-monospace"
                            id="ownerAddress"
                            bind:value={ownerAddress}
                            placeholder="0x... (optional)"
                            title="Must be a valid Ethereum address (0x followed by 40 hex characters) or empty"
                        />
                        {#if customErrors.owner}
                            <div class="invalid-feedback d-block">{customErrors.owner}</div>
                        {/if}
                    </div>
                </div>
            </div>
        </div>

        <div class="row g-3 mb-4">
            <div class="col-12 col-md-6">
                <label for="agreementURI" class="form-label">Agreement document URI</label>
                <input id="agreementURI" class="form-control font-monospace" bind:value={agreementDetails.agreementURI} required />
                <p class="form-text">
                    Confirm the document URI against the terms approved by your protocol.
                    <a href={v3AgreementPdf} target="_blank" rel="noopener noreferrer">View the V3 agreement PDF</a>.
                </p>
            </div>
            <div class="col-12 col-md-6">
                <label for="target-network" class="form-label">V3 deployment network</label>
                <select id="target-network" class="form-select" bind:value={networkId} disabled={checkingValidator || isDeploying}>
                    {#each v3Deployments as item}
                        <option value={item.chain.id}>{item.chain.name}</option>
                    {/each}
                </select>
                <details class="mt-2">
                    <summary>V3 contract addresses on {deployment.chain.name}</summary>
                    <dl>
                        <dt>Factory</dt><dd><code>{deployment.factory}</code></dd>
                        <dt>Registry</dt><dd><code>{deployment.registry}</code></dd>
                        <dt>ChainValidator</dt><dd><code>{deployment.validator}</code></dd>
                    </dl>
                </details>
            </div>
        </div>

        <hr />

        <div class="bounty col-12 col-lg pb-3">
            <h4 class="mb-4">Bounty Terms</h4>
            <p>Enter the percentage and caps approved in your agreement.</p>
            <div class="row">
                <div class="col mb-3" style="min-width: 20ch;">
                    <label for="bountyPercentage" class="form-label">Percentage</label>
                    <div class="input-group">
                        <input
                            type="number"
                            class="form-control no-spinner font-monospace"
                            id="bountyPercentage"
                            bind:value={agreementDetails.bountyTerms.bountyPercentage}
                            min="0"
                            step="1"
                            max="100"
                            required
                        />
                        <span class="input-group-text">%</span>
                    </div>
                </div>
                <div class="col mb-3" style="min-width: 20ch;">
                    <label for="bountyCap" class="form-label">Cap (USD)</label>
                    <div class="input-group">
                        <span class="input-group-text">$</span>
                        <input
                            type="number"
                            class="form-control no-spinner font-monospace {customErrors.cap ? 'is-invalid' : ''}"
                            id="bountyCap"
                            max="9007199254740991"
                            bind:value={agreementDetails.bountyTerms.bountyCapUSD}
                            min="0"
                            step="1"
                            required
                        />
                        {#if customErrors.cap}
                            <div class="invalid-feedback d-block">{customErrors.cap}</div>
                        {/if}
                    </div>
                </div>
                <div class="col mb-3" style="min-width: 20ch;">
                    <label for="aggregateBountyCap" class="form-label">Max Cap (USD)</label>
                    <div class="input-group">
                        <span class="input-group-text">$</span>
                        <input
                            type="number"
                            class="form-control no-spinner font-monospace"
                            id="aggregateBountyCap"
                            max="9007199254740991"
                            bind:value={agreementDetails.bountyTerms.aggregateBountyCapUSD}
                            min="0"
                            step="1"
                        />
                    </div>
                </div>
                <div class="col mb-3" style="min-width: 20ch;">
                    <label for="retainable" class="form-label">Retainable</label>
                    <select
                        class="form-select font-monospace {customErrors.retainable ? 'is-invalid' : ''}"
                        id="retainable"
                        bind:value={agreementDetails.bountyTerms.retainable}
                    >
                        <option value={false}>No</option>
                        <option value={true}>Yes</option>
                    </select>
                    {#if customErrors.retainable}
                        <div class="invalid-feedback d-block">{customErrors.retainable}</div>
                    {/if}
                </div>
                <div class="col mb-3" style="min-width: 20ch;">
                    <label for="identity" class="form-label">Identity</label>
                    <select
                        class="form-select font-monospace"
                        id="identity"
                        bind:value={agreementDetails.bountyTerms.identity}
                    >
                        <option value="Anonymous">Anonymous</option>
                        <option value="Pseudonymous">Pseudonymous</option>
                        <option value="Named">Named</option>
                    </select>
                </div>
            </div>
            <div class="row">
                <div class="col mb-3">
                    <label for="diligenceRequirements" class="form-label">Diligence Requirements</label>
                    <textarea
                        class="form-control font-monospace"
                        id="diligenceRequirements"
                        rows="3"
                        bind:value={agreementDetails.bountyTerms.diligenceRequirements}
                        placeholder="Describe the diligence requirements..."
                    ></textarea>
                </div>
            </div>
        </div>

        <hr />

        <div class="contact col-12 col-md pb-3">
            <h4 class="mb-4">Contact Details</h4>

            <div class="table-responsive">
                <table class="table">
                    <colgroup>
                        <col style="width: 200px" />
                        <col style="width: auto" />
                        <col style="width: 50px" />
                    </colgroup>
                    <thead>
                        <tr>
                            <th scope="col">Name</th>
                            <th scope="col">Contact Information</th>
                            <th scope="col">
                                <div class="text-center">
                                    <button type="button" class="btn-material" onclick={addContact} title="Add Contact">
                                        <span class="material-icon">+</span>
                                    </button>
                                </div>
                            </th>
                        </tr>
                    </thead>
                    <tbody>
                        {#each agreementDetails.contact as contact, contactIndex}
                            <tr>
                                <td>
                                    <input
                                        type="text"
                                        class="form-control form-control-sm font-monospace"
                                        bind:value={contact.name}
                                        placeholder="Contact name"
                                        required
                                        minlength="1"
                                        maxlength="100"
                                    />
                                </td>
                                <td>
                                    <input
                                        type="text"
                                        class="form-control form-control-sm font-monospace"
                                        bind:value={contact.contact}
                                        placeholder="email@example.com or @username"
                                        required
                                        minlength="1"
                                        maxlength="200"
                                    />
                                </td>
                                <td class="text-center">
                                    <button
                                        type="button"
                                        class="btn-material text-danger"
                                        onclick={() => removeContact(contactIndex)}
                                        title="Remove Contact"
                                    >
                                        <span class="material-icon">-</span>
                                    </button>
                                </td>
                            </tr>
                        {/each}
                    </tbody>
                </table>
            </div>
        </div>

        <hr />

        <div class="chains py-3">
            <div class="d-flex justify-content-between align-items-center mb-4">
                <h4 class="mb-0">Chains & Assets</h4>
                <button type="button" class="btn-material" onclick={addChain} title="Add Chain">
                    <span class="material-icon">+</span>
                </button>
            </div>

            {#each agreementDetails.chains as chain, chainIndex}
                <div class="card mb-3">
                    <div class="card-body">
                        <div class="d-flex gap-3 flex-wrap mb-3">
                            <div class="flex-fill" style="min-width: 300px;">
                                <label for="recoveryAddress{chainIndex}" class="form-label"
                                    >Asset Recovery Address</label
                                >
                                <input
                                    type="text"
                                    class="form-control font-monospace"
                                    id="recoveryAddress{chainIndex}"
                                    bind:value={chain.assetRecoveryAddress}
                                    placeholder="0x..."
                                    style="min-width: 0;"
                                    required
                                    title="Must be a valid address for the asset on this caip-2 chain"
                                />
                            </div>
                            <div class="flex-shrink-0" style="min-width: 200px; max-width: 20ch;">
                                <label for="chainId{chainIndex}" class="form-label">Chain ID</label>
                                <input
                                    type="text"
                                    class="form-control font-monospace"
                                    id="chainId{chainIndex}"
                                    bind:value={chain.caip2ChainId}
                                    placeholder="eip155:1"
                                    style="width: 100%;"
                                    required
                                    pattern={caip2Pattern.source}
                                    title="Enter a CAIP-2 identifier such as eip155:1 or sui:mainnet"
                                />
                                <div class="invalid-feedback">
                                    Please provide a valid CAIP-2 chain ID (e.g., eip155:1).
                                </div>
                            </div>
                            <div class="flex-shrink-0 d-flex flex-column">
                                <label for="removeChain{chainIndex}" class="form-label">&nbsp;</label>
                                <button
                                    type="button"
                                    class="btn-material text-danger align-self-end"
                                    onclick={() => removeChain(chainIndex)}
                                    id="removeChain{chainIndex}"
                                    title="Remove Chain"
                                >
                                    <span class="material-icon">-</span>
                                </button>
                            </div>
                        </div>

                        <div class="mb-3">
                            <h6 class="mb-3">Accounts</h6>

                            <div class="table-responsive">
                                <table class="table">
                                    <colgroup>
                                        <col style="width: auto" />
                                        <col style="width: 200px" />
                                        <col style="width: 10px" />
                                    </colgroup>
                                    <thead>
                                        <tr>
                                            <th scope="col">Address</th>
                                            <th scope="col">Child Scope</th>
                                            <th scope="col">
                                                <div class="text-center">
                                                    <button
                                                        type="button"
                                                        class="btn-material"
                                                        onclick={(e) => addAccount(e, chainIndex)}
                                                        title="Add Account"
                                                    >
                                                        <span class="material-icon">+</span>
                                                    </button>
                                                </div>
                                            </th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {#each chain.accounts as account, accountIndex}
                                            <tr>
                                                <td>
                                                    <input
                                                        type="text"
                                                        class="form-control form-control-sm font-monospace"
                                                        bind:value={account.address}
                                                        placeholder="0x..."
                                                        required
                                                        title="Must be a valid address for the asset on this caip-2 chain"
                                                    />
                                                </td>
                                                <td>
                                                    <select
                                                        class="form-select form-select-sm font-monospace"
                                                        bind:value={account.childContractScope}
                                                    >
                                                        <option value="None">None</option>
                                                        <option value="ExistingOnly">Existing Only</option>
                                                        <option value="FutureOnly">Future Only</option>
                                                        <option value="All">All</option>
                                                    </select>
                                                </td>
                                                <td class="text-center">
                                                    <button
                                                        type="button"
                                                        class="btn-material text-danger"
                                                        onclick={() => removeAccount(chainIndex, accountIndex)}
                                                        title="Remove Account"
                                                    >
                                                        <span class="material-icon">-</span>
                                                    </button>
                                                </td>
                                            </tr>
                                        {/each}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>
            {/each}
        </div>

        <hr />

        <div class="generate-output py-3">
            <h4 class="mb-4">Generate Output & Deploy</h4>
            <p>Scope chain IDs must be accepted by the selected network’s V3 ChainValidator.</p>

            {#if scopeError || exportNotice || checkingValidator}
                <p role="status">{scopeError || (checkingValidator ? "Checking scope chains…" : exportNotice)}</p>
            {/if}

            <div class="row g-3 mb-4">
                <div class="col-6 col-md-4">
                    <button type="submit" class="btn btn-primary w-100" data-action="json" disabled={checkingValidator || isDeploying}> Generate JSON </button>
                </div>
                <div class="col-6 col-md-4">
                    <button type="submit" class="btn btn-primary w-100" data-action="tuple" disabled={checkingValidator || isDeploying}> Generate Tuple </button>
                </div>
                <div class="col-12 col-md-4">
                    {#if !wallet}
                        <button
                            type="button"
                            class="btn btn-primary w-100"
                            onclick={handleConnectWallet}
                            disabled={isConnecting}
                        >
                            {isConnecting ? "Connecting..." : "Connect Wallet"}
                        </button>
                    {:else}
                        <button type="submit" class="btn btn-primary w-100" data-action="deploy" disabled={checkingValidator || isDeploying}>
                            {isDeploying ? "Deploying..." : "Deploy Contract"}
                        </button>
                    {/if}
                </div>
            </div>

            {#if walletError}
                <div class="alert alert-danger">
                    <h6>Wallet Connection Error</h6>
                    <p class="mb-0">{walletError}</p>
                </div>
            {/if}

            {#if agreementAddress}
                <p>
                    Agreement <code>{agreementAddress}</code> created.
                    V3 registry <code>{deployedRegistry}</code>.
                </p>
            {/if}

            {#if deploymentError}
                <div class="alert alert-danger">
                    <h6>Deployment Error</h6>
                    <p class="mb-0">{deploymentError}</p>
                </div>
            {/if}

            {#if output}
                <div class="mb-4">
                    <div class="d-flex justify-content-between align-items-center mb-2">
                        <label for="output" class="form-label mb-0">
                            {outputType === "json" ? "V3 Foundry agreementDetails.json" : "V3 AgreementDetails ABI tuple"}
                        </label>
                        <button
                            type="button"
                            class="btn btn-outline-primary btn-sm"
                            onclick={() => navigator.clipboard.writeText(output)}
                        >
                            Copy to Clipboard
                        </button>
                    </div>
                    <textarea
                        class="form-control font-monospace"
                        id="output"
                        rows={outputType === "json" ? 15 : 20}
                        readonly
                        bind:value={output}
                    ></textarea>
                </div>
            {/if}

            {#if deploymentHash}
                <div class="alert alert-success">
                    <h6>Contract Deployed Successfully!</h6>
                    <p class="mb-0">Transaction Hash: <code class="font-monospace">{deploymentHash}</code></p>
                </div>
            {/if}
        </div>
    </form>
</div>


{#if showImportModal}
    <div
        class="modal fade show d-block"
        tabindex="-1"
        aria-labelledby="import-modal-title"
        aria-modal="true"
        role="dialog"
    >
        <div class="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">

            <div class="modal-content">
                <div class="modal-header">
                    <h1 class="modal-title fs-5" id="import-modal-title">Import from Document</h1>
                    <button type="button" class="btn-close" onclick={closeImportModal} aria-label="Close"></button>
                </div>
                <div class="modal-body">
                    {#if importedAgreement}
                        <p>Review the imported recovery addresses and scope before applying them to the form.</p>
                        {#each importedAgreement.chains as chain}
                            <h2 class="fs-6">{chain.caip2ChainId}</h2>
                            <p class="text-break">Recovery address <code>{chain.assetRecoveryAddress}</code></p>
                            <ul>
                                {#each chain.accounts as account}
                                    <li class="text-break">{account.name} <code>{account.address}</code> ({account.childContractScope})</li>
                                {/each}
                            </ul>
                        {/each}
                    {:else}
                        <p class="text-muted mb-3">
                            Copy the "Adoption Details" section from your adoption document as <strong>markdown</strong> and
                            paste it below. Make sure to copy as markdown format (not plain text) for the parser to work correctly.
                        </p>
                        <div class="mb-3">
                            <label for="importTextarea" class="form-label">Document Content (Markdown)</label>
                            <p class="form-text">Include the agreement URI and every bounty field. Enter 0 for an unset aggregate cap.</p>
                            <textarea
                                id="importTextarea"
                                class="form-control font-monospace"
                                rows="15"
                                bind:value={importText}
                                placeholder="Paste your markdown content here..."
                            ></textarea>
                        </div>
                        {#if importError}
                            <div class="alert alert-danger">
                                {importError}
                            </div>
                        {/if}
                    {/if}
                </div>
                <div class="modal-footer">
                    <button type="button" class="btn btn-secondary" onclick={closeImportModal}>Cancel</button>
                    {#if importedAgreement}
                        <button type="button" class="btn btn-secondary" onclick={() => importedAgreement = null}>Edit Markdown</button>
                        <button type="button" class="btn btn-primary" onclick={applyImport}>Apply Import</button>
                    {:else}
                        <button type="button" class="btn btn-primary" onclick={handleImport}>Import</button>
                    {/if}
                </div>
            </div>
        </div>
    </div>

    <div class="modal-backdrop fade show"></div>
{/if}

<style>
    .hero {
        background-color: var(--accent-light);
    }
    .info {
        background-color: var(--accent-light);
        border: 2px solid var(--accent-secondary);
        overflow-x: auto;
        overflow-y: hidden;
    }

    .form-control:focus,
    .form-select:focus {
        border-color: var(--accent-primary);
        box-shadow: 0 0 0 0.2rem rgba(var(--accent-primary-rgb), 0.25);
    }

    .card {
        border-color: var(--accent-secondary);
    }

    .no-spinner::-webkit-outer-spin-button,
    .no-spinner::-webkit-inner-spin-button {
        -webkit-appearance: none;
        margin: 0;
    }

    .no-spinner[type="number"] {
        -moz-appearance: textfield;
        appearance: textfield;
    }

    .btn-material {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 32px;
        height: 32px;
        border: none;
        background: transparent;
        color: #000;
        font-size: 24px;
        font-weight: 300;
        cursor: pointer;
        transition: all 0.15s ease;
        border-radius: 50%;
    }

    .btn-material:hover {
        background: rgba(0, 0, 0, 0.1);
    }

    .btn-material:active {
        background: rgba(0, 0, 0, 0.2);
    }

    .material-icon {
        font-family:
            system-ui,
            -apple-system,
            sans-serif;
        font-style: normal;
        line-height: 1;
        user-select: none;
    }
</style>
