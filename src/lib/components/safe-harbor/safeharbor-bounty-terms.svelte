<script lang="ts">
    interface Props {
        percentage?: number;
        cap?: number;
        retainable: string;
        identity: string;
        diligenceRequirements: string;
        aggregateCap?: number;
    }

    let { percentage, cap, retainable, identity, diligenceRequirements, aggregateCap }: Props = $props();
    const usd = new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: 0,
    });
</script>

<h4 class="mb-4">Bounty Terms</h4>
<div class="row">
    <div class="col-12 col-md">
        <p class="mb-0">Percentage</p>
        <p class="fw-semibold">
            {#if percentage != null}{percentage}%
            {:else}Unavailable{/if}
        </p>
    </div>
    <div class="col-12 col-md">
        <p class="mb-0">Cap</p>
        <p class="fw-semibold">
            {#if cap != null}{usd.format(cap)}
            {:else}Unavailable{/if}
        </p>
    </div>
    {#if aggregateCap}
        <div class="col-12 col-md">
            <p class="mb-0">Aggregate Cap</p>
            <p class="fw-semibold">
                {usd.format(aggregateCap)}
            </p>
        </div>
    {/if}
    <div class="col-12 col-md">
        <p class="mb-0">Retainable</p>
        <p class="fw-semibold">
            {retainable}
        </p>
    </div>
    <div class="col-12 col-md">
        <p class="mb-0">Identity</p>
        <p class="fw-semibold">
            {identity}
        </p>
    </div>
</div>
<div class="row">
    <div class="col-12">
        <p class="mb-0">Diligence Requirements</p>
        <p class="fw-semibold">
            {diligenceRequirements}
        </p>
    </div>
</div>
