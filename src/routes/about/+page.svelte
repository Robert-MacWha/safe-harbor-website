<script lang="ts">
    import GlassContainer from "$lib/components/glass-container.svelte";
    import GlassCard from "$lib/components/glass-card.svelte";
    import FatCard from "$lib/components/fat-card.svelte";

    import magnifierImg from "$lib/images/magnifier.png";
    import messagesImg from "$lib/images/messages.png";
    import securityImg from "$lib/images/security.png";
    import whyImg from "$lib/images/why.svg";

    import { PrettyCurrency } from "$lib/currency";

    import RescueImpact from "$lib/components/rescue-impact.svelte";
    import { adopterBreakdown, adopterTvlLabel } from "$lib/stats-labels";

    let { data } = $props();
    const stats = $derived(data.statistics);
    const tvl = $derived(stats.aggregate_adopter_tvl);
    const rescueTotals = $derived(stats.safe_harbor_rescues.cumulative);
</script>

<svelte:head>
    <title>Safe Harbor</title>
</svelte:head>

<div class="pt-4"></div>

<div class="hero mt-6 pt-6 pb-6">
    <div class="container d-flex flex-column align-items-center text-center">
        <div>
            <h1>Empowering Whitehats,<br />Protecting Protocols</h1>
            <div class="mb-3"></div>
        </div>

        <div class="row w-100">
            <div class="col-lg-2"></div>
            <div class="col">
                <h5>
                    Join forces with whitehats through the Safe Harbor initiative to create a robust defense against
                    hacks.
                </h5>
                <div class="mb-4"></div>

                <GlassContainer>
                    <div class="row px-5 py-4">
                        <div class="col px-4">
                            <h3>{stats.active_adopters ?? "—"}</h3>
                            <p class="text-center mb-0">Active adopters</p>
                        </div>
                        <div class="col px-4">
                            <h3>{tvl.usd === null ? "—" : `$${PrettyCurrency(tvl.usd)}`}</h3>
                            <p class="text-center mb-0">{adopterTvlLabel(tvl)}</p>
                        </div>
                    </div>
                </GlassContainer>
                <p class="mt-3 mb-1">{adopterBreakdown(stats)}</p>
                <p class="mb-1">{stats.listings ?? "—"} database listings · {stats.active_chain_count} active scope chains</p>
                {#if stats.directory.status === "stale"}<p class="mb-0">Showing the last available directory snapshot.</p>{/if}
                {#if stats.directory.missing_agreements.length}<p class="mb-0">Some indexed agreements are unavailable.</p>{/if}
            </div>
            <div class="col-lg-2"></div>
        </div>
    </div>
</div>

<RescueImpact stats={stats.safe_harbor_rescues} />

<div class="why container pt-6 pb-6">
    <div class="row">
        <div class="col-12 col-lg gx-5 d-flex align-items-center justify-content-center mb-4">
            <div>
                <h2>Why Safe Harbor?</h2>
                <p>
                    Over the past years, billions of dollars have been lost to crypto hacks. The Safe Harbor initiative
                    seeks to reduce these losses by enabling whitehats to protect vulnerable funds. By joining,
                    protocols can set up clear asset recovery procedures, including recovery addresses and bounty terms.
                    Each agreement sets its own bounty percentage and caps.
                </p>
            </div>
        </div>
        <div class="col-12 col-lg d-flex align-items-center justify-content-center">
            <img src={whyImg} alt="Hero" class="img-fluid showcase" />
        </div>
    </div>
</div>

<div class="how container pt-6 pb-6">
    <h2>How it Works?</h2>
    <p>
        The Safe Harbor initiative functions similarly to a bug bounty program but focuses on active or qualifying imminent exploits.
        By pre-establishing a framework for responding to those exploits, whitehats will have clarity on how to act and will be more likely to intervene.
    </p>

    <div class="pb-3"></div>

    <div class="row">
        <div class="col-12 col-md d-flex mb-3">
            <GlassCard
                icon={magnifierImg}
                title="Review and Decide"
                text="Protocols evaluate the Safe Harbor agreement and decide on key terms, such as in-scope assets and reward structures."
            />
        </div>
        <div class="col-12 col-md d-flex mb-3">
            <GlassCard
                icon={messagesImg}
                title="Governance Proposal"
                text="For DAOs, a governance proposal is created and voted on to adopt the Safe Harbor agreement."
            />
        </div>
        <div class="col-12 col-md d-flex mb-3">
            <GlassCard
                icon={securityImg}
                title="Adoption"
                text="See the agreement’s Adoption Procedures."
                href="https://github.com/security-alliance/safe-harbor/blob/78ba9237377a9622439cbab41a5336673cea1b92/documents/agreement.md#L163"
            />
        </div>
    </div>
</div>

<div class="interested pt-6 pb-6">
    <div class="container">
        <h2 class="mb-3">Interested in Joining?</h2>

        <div class="row mb-4">
            <div class="col-12 col-md d-flex">
                <FatCard title="Step 1">
                    <p>View the protocols that have already signed up and learn about their agreements.</p>

                    <a href="/">View Safe Harbor database</a>
                </FatCard>
            </div>
            <div class="col-12 col-md d-flex">
                <FatCard title="Step 2">
                    <p>Contact us now to adopt Safe Harbor</p>
                    <a href="https://form.typeform.com/to/QF3YjWno">Sign up here</a>
                </FatCard>
            </div>
        </div>
        <p>
            For a comprehensive guide on adopting the Safe Harbor initiative, refer to our detailed <a
                href="https://frameworks.securityalliance.org/safe-harbor/self-adoption-guide">written guide</a
            >
        </p>
    </div>
</div>

<section id="methodology" class="container py-4">
    <h2>Methodology</h2>
    <p>
        Active adopters are protocols with a verified active SEAL registry registration, published partner-platform
        Safe Harbor terms, or governance adoption with a deployed agreement and no verified registration.
        Listings count joined Firestore directory records. Shared products can have separate listings.
        First-time adoptions count each entity’s earliest verified date by UTC year. Registry re-registrations and
        migrations preserve the original date. The feed also reports a separate registration-only series.
    </p>
    <p>
        Active scope counts distinct CAIP-2 identifiers, excluding verified discontinued chains and testnets.
        It is a lower bound from the dated review. Dogechain is included and its operational status is unconfirmed.
        The official registry count covers {stats.registry_deployment_chain_count} documented production deployments
        by chain across {stats.registry_versions.map(version => version.label).join(", ")}, including historical deployments.
        The JSON identifies Arbitrum Nova and testnets separately.
    </p>
    <p>
        Aggregate TVL sums dated, available Firestore observations from DeFiLlama. The date is the oldest included observation.
        The labelled December 8, 2026 DeFiLlama snapshot remains the headline until Firestore covers every protocol
        included in that snapshot, accounting for overlaps. The JSON also reports the Firestore subtotal and sample size.
        The fallback timestamp marks the end of the capture window. Boros is excluded when Pendle’s TVL includes it.
        Monolith’s separately measured TVL is included. TVL describes whole protocols and can overlap across protocols.
    </p>
    <p>
        The confirmed rescue accounting covers {rescueTotals.operations} operations. It records
        {rescueTotals.net_usd === null ? "—" : `$${PrettyCurrency(Math.round(rescueTotals.net_usd / 100_000) * 100_000)}`} net
        and {rescueTotals.bounty_usd === null ? "—" : `$${PrettyCurrency(Math.round(rescueTotals.bounty_usd / 1_000) * 1_000)}`} in bounties.
        The figures use USD at incident-date prices. Gross is the value secured, returned is what
        reached recovery wallets, and net deducts separately paid bounties from returned funds. Bounties include
        amounts retained or paid. An operation groups a rescuer’s activity on one chain for an incident.
        Balancer Arbitrum is tracked separately as program-associated because individual eligibility is unresolved.
    </p>
    <p>
        <a href="/api/stats.json">Statistics JSON</a> includes annual rescue and adoption totals, dataset coverage,
        listing status, double-count exclusions and the dates of the registry and directory evidence.
    </p>
</section>

<style>
    .hero {
        background: url("$lib/images/hero.svg") top center;
        background-size: cover;
        color: white;
    }

    .interested {
        background: linear-gradient(180deg, rgba(240, 246, 255, 0) 0%, #f0f6ff 100%);
    }
</style>
