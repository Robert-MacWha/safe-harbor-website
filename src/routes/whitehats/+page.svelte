<script lang="ts">
    import { PrettyCurrency } from "$lib/currency";
    import ChainIcon from "$lib/components/chain-icon.svelte";
    import LockIcon from "$lib/images/database/lock.png";
    import MoneyIcon from "$lib/images/database/money.png";
    import HeroSvg from "$lib/images/database/hero.svg";
    import RescueDetailsDropdown from "$lib/components/rescue-details-dropdown.svelte";
    import { safeHarborRescues, otherRescues, rescueStats } from "$lib/rescues";

    const totals = rescueStats.cumulative;
    const catalogs = [
        { id: "safe-harbor", title: "Safe Harbor rescue operations", entries: safeHarborRescues },
        { id: "other-rescues", title: "Other whitehat rescues", entries: otherRescues },
    ];
</script>

<svelte:head>
    <title>Whitehat Rescues</title>
</svelte:head>

<div class="pt-4 mt-2"></div>

<div class="hero mt-6 py-5">
    <img src={HeroSvg} class="hero-bg" alt="" aria-hidden="true" />
    <div class="container d-flex flex-column align-items-center text-center">
        <div>
            <h2 class="mb-4">Whitehat Rescues</h2>
        </div>

        <div class="row w-100">
            <div class="col-lg-2"></div>
            <div class="col">
                <div class="row">
                    <div class="col-10 col-md-6 mb-3 mx-auto">
                        <div
                            class="card flex-fill py-2 px-3 rounded text-start"
                        >
                            <p class="mb-1">Confirmed Safe Harbor operations</p>
                            <h4 class="mb-0">{totals.operations}</h4>
                            <img
                                src={LockIcon}
                                class="card-img-top"
                                alt="icon"
                            />
                        </div>
                    </div>
                    <div class="col-10 col-md-6 mb-3 mx-auto">
                        <div
                            class="card flex-fill py-2 px-3 rounded text-start"
                        >
                            <p class="mb-1">Confirmed gross rescued</p>
                            <h4 class="mb-0">{totals.gross_usd === null ? "—" : `$${PrettyCurrency(totals.gross_usd)}`}</h4>
                            <img
                                src={MoneyIcon}
                                class="card-img-top"
                                alt="icon"
                            />
                        </div>
                    </div>
                </div>
            </div>
            <div class="col-lg-2"></div>
        </div>
    </div>
</div>

<div class="db">
    <div class="container py-5">
        <h4>Whitehat Rescues</h4>
        <p>
            This page aims to record all known whitehat rescues where security
            researchers have helped save assets from protocols under active
            exploit, often racing the hacker to secure the funds. Over the years
            whitehat actions have saved tens of millions of dollars in Defi.
        </p>
        <p>
            SEAL Safe Harbor encourages these good-faith actors by providing a
            legal framework for responsible disclosure and asset recovery. All
            credit for the rescues goes to the whitehats.
        </p>

        {#each catalogs as catalog}
            <section id={catalog.id} class="mb-4">
                <h3>{catalog.title}</h3>
                <div class="overflow-x-auto overflow-y-hidden">
                    <table class="table">
                        <thead>
                            <tr>
                                <th scope="col" class="p-3">Whitehat</th>
                                <th scope="col" class="p-3">Protocol</th>
                                <th scope="col" class="p-3">Chain</th>
                                <th scope="col" class="p-3">Gross estimate (USD)</th>
                                <th scope="col" class="p-3">{catalog.id === "safe-harbor" ? "Incident date" : "Catalog date"}</th>
                                {#if catalog.id === "safe-harbor"}
                                    <th scope="col" class="p-3">First return (UTC)</th>
                                {/if}
                            </tr>
                        </thead>
                        <tbody>
                            {#each catalog.entries as rescue, index}
                                {@const value = rescue.gross_usd ?? rescue.value}
                                {@const rescueId = `${catalog.id}-${index}`}
                                {@const hasDetails =
                                    rescue.safe_harbor ||
                                    rescue.report ||
                                    rescue.note ||
                                    (rescue.value_tokens &&
                                        rescue.value_tokens.length > 0) ||
                                    (rescue.whitehat_transactions &&
                                        rescue.whitehat_transactions.length > 0) ||
                                    (rescue.recovery_transactions &&
                                        rescue.recovery_transactions.length > 0)}
                                <tr
                                    data-aos="fade-up"
                                    data-aos-anchor-placement="top-bottom"
                                    data-aos-duration="600"
                                >
                                    <th scope="row" class="p-3 whitehat-column">
                                        {#if hasDetails}
                                            <input
                                                type="checkbox"
                                                id={rescueId}
                                                class="rescue-toggle"
                                            />
                                            <label
                                                for={rescueId}
                                                class="rescue-toggle-label"
                                            >
                                                <span
                                                    class="down material-symbols-outlined"
                                                    >keyboard_arrow_down</span
                                                >
                                            </label>
                                        {/if}
                                        <p>{rescue.whitehat}</p>
                                    </th>
                                    <td class="p-3">
                                        <p>{rescue.protocol}</p>
                                    </td>
                                    <td class="p-3">
                                        <ChainIcon chainID={rescue.chain} />
                                    </td>
                                    <td class="p-3">
                                        <p>{value === undefined ? "—" : `$${PrettyCurrency(value)}`}</p>
                                    </td>
                                    <td class="p-3">
                                        <p>{rescue.date}</p>
                                    </td>
                                    {#if catalog.id === "safe-harbor"}
                                        <td class="p-3"><p>{rescue.return_date ?? "—"}</p></td>
                                    {/if}
                                </tr>
                                {#if hasDetails}
                                    <RescueDetailsDropdown {rescue} columns={catalog.id === "safe-harbor" ? 6 : 5} />
                                {/if}
                            {/each}
                        </tbody>
                    </table>
                </div>

            </section>
        {/each}

        <p>
            Other catalog values are estimates based on token prices at the time of fund
            recovery or, where unavailable, at the time of the whitehat
            transaction. Token prices can be incredibly volatile during active
            exploits so these values should be treated as order-of-magnitude
            estimates rather than exact figures. For more precise values, see
            the individually reported tokens.
        </p>
        <p>
            If you know of a whitehat rescue that is not listed here, please
            submit an issue on our <a
                href="https://github.com/Robert-MacWha/safe-harbor-website"
                >GitHub repository</a
            >. More information about the whitehat rescues listed here can also
            be found in our repository, including links to reports and
            transaction hashes.
        </p>
    </div>
</div>

<style>
    .hero {
        position: relative;
        color: white;
        overflow: hidden;

        .hero-bg {
            position: absolute;
            inset: 0;
            width: 100%;
            height: 100%;
            object-fit: cover;
            z-index: 0;
            pointer-events: none;
        }

        .container {
            position: relative;
            z-index: 1;
        }


        .card {
            position: relative;
            border: 1px solid #b9d6ff;
            padding-right: 65px !important;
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
                    color: var(--text-secondary);
                    font-weight: 600;
                    white-space: nowrap;
                    width: fit-content;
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

                .whitehat-column {
                    position: relative;
                    padding-left: 2.5rem !important;

                    .rescue-toggle {
                        display: none;
                    }

                    .rescue-toggle-label {
                        cursor: pointer;
                        color: var(--text-secondary);
                        position: absolute;
                        top: 50%;
                        left: 0.5rem;
                        transform: translateY(-50%);

                        .down {
                            display: block;
                            transition: transform 0.2s ease;
                        }
                    }
                }

                p {
                    color: var(--text-secondary);
                    font-weight: 400;
                    margin-bottom: 0.25em;
                }

            }
        }
    }


    :global(tr.rescue-details) {
        display: none;
    }

    tr:has(.rescue-toggle:checked) + :global(tr.rescue-details) {
        display: table-row;
    }

    tr:has(.rescue-toggle:checked) .rescue-toggle-label .down {
        transform: rotate(180deg);
    }
</style>
