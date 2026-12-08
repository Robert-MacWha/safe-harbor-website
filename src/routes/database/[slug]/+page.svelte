<script lang="ts">
    import SafeHarborImmunefiV1 from "$lib/components/safe-harbor/safe-harbor-immunefi-v1.svelte";
    import SafeHarborCantinaV1 from "$lib/components/safe-harbor/safe-harbor-cantina-v1.svelte";
    import SafeHarborV1 from "$lib/components/safe-harbor/safe-harbor-v1.svelte";
    import SafeHarborV2 from "$lib/components/safe-harbor/safe-harbor-v2.svelte";

    let { data } = $props();
    const protocol = $derived(data.protocol);
    const safeHarbor = $derived(protocol.safeHarborContent);
    const adoption = $derived(data.adoption);
    const indexedTermsNeedReview = $derived(adoption?.needsReview ?? true);
    const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
</script>

<svelte:head>
    <title>{protocol.name} - Safe Harbor Database</title>
</svelte:head>

<div class="db pb-1">
    {#if adoption?.registrationStatus === "superseded"}
        <div class="container pt-4">
            <p class="mb-1"><a href={adoption.registrationUrl}>Current registration</a></p>
            {#if adoption.snapshotBounty}
                <p class="mb-1">
                    {[adoption.snapshotBounty.percentage].flat().map(value => `${value}%`).join(", ")} bounty ·
                    {[adoption.snapshotBounty.cap_usd].flat().map(value => usd.format(value)).join(", ")} individual cap
                </p>
            {/if}
        </div>
        <details class="container py-2">
            <summary>Historical indexed agreement</summary>
            {@render agreement()}
        </details>
    {:else}
        {#if indexedTermsNeedReview}
            <p class="container pt-4 mb-0">{adoption?.registrationStatus === "governance-adopted-unregistered"
                ? "Governance-adopted · Unverified indexed terms" : "Unverified indexed terms"}</p>
        {/if}
        {@render agreement()}
    {/if}
</div>

{#snippet agreement()}
    {#key data.id}
        {#if safeHarbor.version === "seal-1"}
            <SafeHarborV1 {protocol} {safeHarbor} />
        {:else if safeHarbor.version === "seal-2"}
            <SafeHarborV2 {protocol} {safeHarbor} />
        {:else if safeHarbor.version === "immunefi-1"}
            <SafeHarborImmunefiV1 {protocol} {safeHarbor}
                missingBounty={Boolean(adoption && !adoption.needsReview && !adoption.snapshotBounty)} />
        {:else if safeHarbor.version === "cantina-1"}
            <SafeHarborCantinaV1 {protocol} {safeHarbor} />
        {:else}
            <p class="p-4">Safe Harbor Agreement version not supported.</p>
        {/if}
    {/key}
{/snippet}

<style>
    .db {
        background: linear-gradient(
            180deg,
            rgba(240, 246, 255, 0) 0%,
            #f0f6ff 100%
        );
        height: fit-content;
    }
</style>
