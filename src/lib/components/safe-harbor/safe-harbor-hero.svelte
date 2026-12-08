<script lang="ts">
    import type { Chain } from "$lib/chains";
    import { PrettyCurrency } from "$lib/currency";
    import { protocolIcon } from "$lib/protocol-icon";
    import { agreementViewer } from "$lib/firebase/agreementDetailsV2Utils";

    interface Props {
        name: string;
        website: string;
        icon?: string;
        agreementDate?: string;
        tvl?: number;
        agreementURI?: string;
        chain?: Chain;
        registryTransaction?: string;
        adoptionProposalURI?: string;
        immunefiPage?: string;
        bugBountyPage?: string;
    }

    let props: Props = $props();

    function webLink(value?: string) {
        if (!value) return undefined;
        try {
            const url = new URL(value);
            return url.protocol === "https:" || url.protocol === "http:" ? url.href : undefined;
        } catch {
            return undefined;
        }
    }

    const agreementHref = $derived(agreementViewer(props.agreementURI));
    const adoptionProposalHref = $derived(agreementViewer(props.adoptionProposalURI));
    const immunefiHref = $derived(webLink(props.immunefiPage));
    const bugBountyHref = $derived(webLink(props.bugBountyPage));
    const registryTxHref =
        props.chain && props.registryTransaction
            ? props.chain?.TXScan.replace("{tx}", props.registryTransaction)
            : undefined;
</script>

<div class="hero">
    <div class="container pt-2 mb-5">
        <div class="name mb-4">
            <div class="d-flex flex-row align-items-center">
                {#if props.icon}
                    <img src={protocolIcon(props.icon)} alt="Icon" />
                {/if}

                <div class="ms-2 id">
                    <h4 class="mb-0">{props.name}</h4>
                    <p class="mb-0">{props.website}</p>
                </div>
            </div>
        </div>
        <div class="stats">
            <div class="d-flex flex-row flex-wrap align-items-center">
                {#if props.agreementDate}
                    <div class="me-2 mb-3">
                        <p class="tag tag-secondary">
                            Indexed registration date {props.agreementDate}
                        </p>
                    </div>
                {/if}
                {#if props.tvl}
                    <div class="me-2 mb-3">
                        <p class="tag tag-secondary">
                            ${PrettyCurrency(props.tvl)} TVL
                        </p>
                    </div>
                {/if}
                {#if props.agreementURI}
                    <div class="me-2 mb-3">
                        {#if agreementHref}
                            <a class="tag tag-secondary" href={agreementHref}>Agreement</a>
                        {:else}
                            <p class="tag tag-secondary text-break mb-0">Agreement URI {props.agreementURI}</p>
                        {/if}
                    </div>
                {/if}
                {#if registryTxHref}
                    <div class="me-2 mb-3">
                        <a class="tag tag-secondary" href={registryTxHref}
                            >Registry Transaction</a
                        >
                    </div>
                {/if}
                {#if adoptionProposalHref}
                    <div class="me-2 mb-3">
                        <a
                            class="tag tag-secondary"
                            href={adoptionProposalHref}
                        >
                            Adoption Proposal
                        </a>
                    </div>
                {/if}
                {#if immunefiHref}
                    <div class="me-2 mb-3">
                        <a class="tag tag-secondary" href={immunefiHref}>
                            Immunefi
                        </a>
                    </div>
                {/if}
                {#if bugBountyHref}
                    <div class="me-2 mb-3">
                        <a class="tag tag-secondary" href={bugBountyHref}>
                            Bug Bounty
                        </a>
                    </div>
                {/if}
            </div>
        </div>
    </div>
</div>

<style>
    .name {
        position: relative;

        img {
            border-radius: 200px;
            width: 48px;
            height: 48px;
        }
    }
</style>
