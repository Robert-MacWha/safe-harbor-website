<script lang="ts">
    import type { rescueStats } from "$lib/rescues";

    let { stats }: { stats: typeof rescueStats } = $props();
    const totals = $derived(stats.cumulative);

    const usd = new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        notation: "compact",
        maximumFractionDigits: 1,
    });
</script>

<section class="container py-4" aria-label="Safe Harbor rescue impact">
    <h2>Safe Harbor rescue impact</h2>
    <dl class="row mb-2">
        <div class="col">
            <dt>Gross rescued</dt>
            <dd class="fs-4">{totals.gross_usd === null ? "—" : usd.format(totals.gross_usd)}</dd>
        </div>
        <div class="col">
            <dt>Returned to recovery wallets</dt>
            <dd class="fs-4">{totals.returned_usd === null ? "—" : usd.format(totals.returned_usd)}</dd>
        </div>
        <div class="col">
            <dt>Incidents</dt>
            <dd class="fs-4">{totals.incidents}</dd>
        </div>
    </dl>
    <p class="mb-0">USD estimates use incident-date prices.</p>
</section>
