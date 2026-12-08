<script lang="ts">
    import ChainIcon from "$lib/components/chain-icon.svelte";
    import lockIcon from "$lib/images/database/lock.png";
    import moneyIcon from "$lib/images/database/money.png";

    import RescueImpact from "$lib/components/rescue-impact.svelte";
    import { adopterBreakdown, adopterTvlLabel } from "$lib/stats-labels";
    import { PrettyCurrency } from "$lib/currency";
    import { protocolIcon } from "$lib/protocol-icon";

    let { data } = $props();
    const stats = $derived(data.statistics);
    const tvl = $derived(stats.aggregate_adopter_tvl);
    const tvlLabel = $derived(adopterTvlLabel(tvl));
    const breakdown = $derived(adopterBreakdown(stats));

    type SortCol = 'name' | 'tvl' | 'category' | 'kyc';
    let sortCol = $state<SortCol | null>(null);
    let sortDir = $state<'asc' | 'desc'>('asc');

    function setSort(col: SortCol) {
        if (sortCol === col) {
            sortDir = sortDir === 'asc' ? 'desc' : 'asc';
        } else {
            sortCol = col;
            sortDir = 'asc';
        }
    }
</script>

<svelte:head>
    <title>Safe Harbor</title>
</svelte:head>

<div class="pt-4 mt-2"></div>

<div class="hero mt-6 py-5">
    <div class="container d-flex flex-column align-items-center text-center">
        <div>
            <h2 class="mb-4">SEAL Whitehat Safe Harbor</h2>
        </div>

        <div class="row w-100">
            <div class="col-lg-2"></div>
            <div class="col">
                <div class="row">
                    <div class="col-10 col-md-6 mb-3 mx-auto">
                        <div
                            class="card flex-fill py-2 px-3 rounded text-start"
                        >
                            <p class="mb-1">Active adopters</p>
                            <h4 class="mb-0">{stats.active_adopters ?? "—"}</h4>
                            <img
                                src={lockIcon}
                                class="card-img-top"
                                alt="icon"
                            />
                        </div>
                    </div>
                    <div class="col-10 col-md-6 mb-3 mx-auto">
                        <div
                            class="card flex-fill py-2 px-3 rounded text-start"
                        >
                            <p class="mb-1">{tvlLabel}</p>
                            <h4 class="mb-0">{tvl.usd === null ? "—" : `$${PrettyCurrency(tvl.usd)}`}</h4>
                            <img
                                src={moneyIcon}
                                class="card-img-top"
                                alt="icon"
                            />
                        </div>
                    </div>
                </div>
            </div>
            <div class="col-lg-2"></div>
        </div>
        <div class="mt-2">
            <p class="mb-1">{stats.listings ?? "—"} database listings · {stats.active_chain_count} active scope chains</p>
            <p class="mb-0 small">{breakdown}</p>
            {#if stats.directory.status === "stale"}<p class="mb-0 small">Showing the last available directory snapshot.</p>{/if}
            {#if stats.directory.missing_agreements.length}<p class="mb-0 small">Some indexed agreements are unavailable.</p>{/if}
        </div>
    </div>
</div>

<RescueImpact stats={stats.safe_harbor_rescues} />

{#if data.protocols}
    {@const protocols = data.protocols}
    {@const sorted = sortCol === null ? protocols : [...protocols].sort((a, b) => {
        let av: string | number, bv: string | number;
        if (sortCol === 'name')          { av = a.name;           bv = b.name; }
        else if (sortCol === 'tvl')      { av = a.reportedTvl ?? -1; bv = b.reportedTvl ?? -1; }
        else if (sortCol === 'category') { av = a.category ?? '';  bv = b.category ?? ''; }
        else                             { av = a.safeHarborContent.agreementDetails?.bountyTerms?.identity ?? ''; bv = b.safeHarborContent.agreementDetails?.bountyTerms?.identity ?? ''; }
        if (av < bv) return sortDir === 'asc' ? -1 : 1;
        if (av > bv) return sortDir === 'asc' ? 1 : -1;
        return 0;
    })}
    <div class="db">
        <div class="container py-5">
            <div class="overflow-x-auto overflow-y-hidden">
                {#if protocols.length === 0}
                    <div class="text-center">
                        <h3>No agreements available</h3>
                        <p>
                            The directory currently has no available agreement records.
                        </p>
                    </div>
                {:else}
                    <table class="table">
                        <thead>
                            <tr>
                                <th scope="col" class="p-3 sort-col" onclick={() => setSort('name')}
                                    ><p class="mb-0">Protocol Name <span class="sort-icon">{sortCol === 'name' ? (sortDir === 'asc' ? '↑' : '↓') : '⇅'}</span></p></th
                                >
                                <th scope="col" class="p-3 sort-col" onclick={() => setSort('tvl')}
                                    ><p class="mb-0">TVL <span class="sort-icon">{sortCol === 'tvl' ? (sortDir === 'asc' ? '↑' : '↓') : '⇅'}</span></p></th
                                >
                                <th scope="col" class="p-3"
                                    ><p class="mb-0">Chain(s)</p></th
                                >
                                <th scope="col" class="p-3 sort-col" onclick={() => setSort('category')}
                                    ><p class="mb-0">Category <span class="sort-icon">{sortCol === 'category' ? (sortDir === 'asc' ? '↑' : '↓') : '⇅'}</span></p></th
                                >
                                <th scope="col" class="p-3 sort-col" onclick={() => setSort('kyc')}
                                    ><p class="mb-0">KYC <span class="sort-icon">{sortCol === 'kyc' ? (sortDir === 'asc' ? '↑' : '↓') : '⇅'}</span></p></th
                                >
                            </tr>
                        </thead>

                        <tbody>
                            {#each sorted as protocol}
                                <tr
                                    data-aos="fade-up"
                                    data-aos-anchor-placement="top-bottom"
                                    data-aos-duration="600"
                                >
                                    <th scope="row" class="p-3"
                                        ><a
                                            href="/database/{protocol.id}"
                                            class="d-flex flex-row align-items-center"
                                        >
                                            {#if protocol.icon}
                                                <img
                                                    src={protocolIcon(protocol.icon)}
                                                    alt="Icon"
                                                />
                                            {/if}
                                            <p class="ms-2 mb-0">
                                                {protocol.name}
                                            </p>
                                        </a></th
                                    >
                                    <td class="p-3"
                                        ><p>{protocol.reportedTvl === null ? "—" : `$${PrettyCurrency(protocol.reportedTvl)}`}</p></td
                                    >
                                    <td class="p-3">
                                        <div class="d-flex flex-row">
                                            {#if protocol.safeHarborContent.version !== "cantina-1" && protocol.safeHarborContent.agreementDetails.chains}
                                                {#if protocol.safeHarborContent.version === "seal-1"}
                                                    {#each protocol.safeHarborContent.agreementDetails.chains.slice(0, 6) as chain}
                                                        <ChainIcon
                                                            chainID={chain.id}
                                                            lazy
                                                        />
                                                    {/each}
                                                {:else if protocol.safeHarborContent.version === "seal-2"}
                                                    {#each protocol.safeHarborContent.agreementDetails.chains.slice(0, 6) as chain}
                                                        <ChainIcon
                                                            chainID={chain.caip2ChainId}
                                                            lazy
                                                        />
                                                    {/each}
                                                {/if}
                                                {#if protocol.safeHarborContent.agreementDetails.chains.length > 6}
                                                    <span>...</span>
                                                {/if}
                                            {/if}
                                        </div>
                                    </td>
                                    <td class="p-3"
                                        ><p>
                                            {protocol.category
                                                ? protocol.category
                                                : ""}
                                        </p></td
                                    >
                                    <td class="p-3"
                                        ><p>
                                            {protocol.safeHarborContent.agreementDetails?.bountyTerms?.identity ?? ""}
                                        </p></td
                                    >
                                </tr>
                            {/each}
                        </tbody>
                    </table>
                {/if}
            </div>
        </div>
    </div>
{:else}
    <div class="db">
        <div class="container py-5">
            <div class="text-center">
                <h3>Agreement directory temporarily unavailable</h3>
            </div>
        </div>
    </div>
{/if}

<style>
    .hero {
        background: url("$lib/images/database/hero.svg") center;
        background-size: cover;
        color: white;

        .card {
            position: relative;
            padding-right: 65px !important;
            border: 1px solid #b9d6ff;
            .card-img-top {
                width: 40px;
                height: 40px;
                aspect-ratio: 1;
                position: absolute;
                top: 50%;
                transform: translateY(-50%);
                right: 15px;
            }
        }
    }

    .db {
        background: linear-gradient(
            180deg,
            rgba(240, 246, 255, 0) 0%,
            #f0f6ff 100%
        );

        .container {
            overflow-x: auto;
        }

        table {
            border: 1px solid #dcdfe4;
            table-layout: auto;
            thead {
                border-bottom: 1px solid #dcdfe4;
                th {
                    background: var(--bg-secondary);
                    p {
                        color: var(--text-secondary);
                        font-weight: 600;
                        white-space: nowrap;
                        width: fit-content;
                    }
                }
            }

            tbody {
                tr {
                    td,
                    th {
                        white-space: nowrap;
                    }

                    &:hover {
                        th,
                        td {
                            background-color: var(--bg-secondary);
                        }
                    }
                }

                p,
                a {
                    color: var(--text-secondary);
                    font-weight: 400;
                    margin-bottom: 0.25em;
                }

                img {
                    border-radius: 200px;
                    width: 32px;
                    height: 32px;
                }
            }
        }
    }

    .sort-col { cursor: pointer; user-select: none; }
    .sort-icon { opacity: 0.5; font-size: 0.85em; }
    th.sort-col:hover .sort-icon { opacity: 1; }


</style>
