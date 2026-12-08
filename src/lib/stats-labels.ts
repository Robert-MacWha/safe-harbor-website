import type { PublicStats } from '$lib/server/stats';

const utcDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' });

export function adopterTvlLabel(tvl: PublicStats['aggregate_adopter_tvl']) {
    const date = tvl.as_of ? `, as of ${utcDate.format(new Date(tvl.as_of))} UTC` : '';
    const dataset = tvl.dataset === 'fallback' ? ', fallback snapshot'
        : tvl.dataset === 'firestore' && tvl.unavailable_slugs.length ? ', partial' : '';
    return `Aggregate TVL of adopting protocols (DeFiLlama${date}${dataset})`;
}

export function adopterBreakdown(stats: PublicStats) {
    const { direct, partner_platform, governance_adopted_unregistered } = stats.active_adopters_by_relationship;
    return `${direct} registered on-chain, ${partner_platform} via partner-platform terms, ${governance_adopted_unregistered} governance-adopted with a deployed agreement and no registry registration. Verified ${utcDate.format(new Date(stats.directory.reconciliation_as_of))} UTC.`;
}
