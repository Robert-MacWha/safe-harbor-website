import { rescueStats } from '$lib/rescues';
import { getDirectory, getProtocol } from './directory';
import facts from './adoption-facts.json';
import tvl from './tvl-snapshot.json';

interface AdoptionFact {
    name: string;
    entity: string;
    relationship: 'direct' | 'partner-platform' | 'product-of-another-listing' | 'governance-adopted-unregistered';
    status: string;
    original_adoption_date: string | null;
    evidence_url: string;
    notes: string;
    reviewed_reference: string | null;
    reviewed_registration_tx: string | null;
    reviewed_agreement_address?: string;
    reviewed_registry_chain?: number | null;
    reviewed_agreement_updated_at?: string;
    current_registrations?: Array<{ tx: string; agreement: string; chain: string; url: string }>;
    scope_first_registration_date: string | null;
    verified_active_by_date?: string;
    bounty_terms?: { percentage: number | number[]; cap_usd: number | number[] };
    indexed_registration_status?: string | null;
    active_scope_caip2: string[];
    registry_versions?: string[];
    parent_slug?: string;
}

type IndexedProtocol = NonNullable<Awaited<ReturnType<typeof getProtocol>>>;
const adoptionFacts = facts.listings as Record<string, AdoptionFact>;
const fallback: Record<string, { usd: number | null }> = tvl.observations;
const knownOverlap: Record<string, { included_in: string; evidence_url: string }> = tvl.double_count_exclusions;
const officialRegistryChains = [...new Set(facts.registry.versions.flatMap(version =>
    version.deployments.map(deployment => deployment.caip2)))].sort();
const excludedChains = new Set([...Object.keys(facts.discontinued_chains), ...facts.registry.testnets]);

function canonicalSlug(slug: string) {
    return slug === 'navi-protocol' ? 'navi' : slug;
}

function active(fact: AdoptionFact) {
    return fact.status === 'active' || (fact.status === 'not registered' &&
        (fact.relationship === 'governance-adopted-unregistered' || fact.relationship === 'partner-platform'));
}

export function agreementEvidence(id: string, row?: IndexedProtocol) {
    const fact = adoptionFacts[canonicalSlug(id)];
    if (!fact) return null;
    const indexedAgreement = row?.agreement;
    const registration = indexedAgreement && 'registryTransaction' in indexedAgreement ? indexedAgreement : undefined;
    const tx = registration?.registryTransaction?.toLowerCase() || null;
    const address = registration?.agreementAddress?.toLowerCase();
    const historicalRegistration = Boolean(tx && address && fact.indexed_registration_status === 'superseded' &&
        tx === fact.reviewed_registration_tx && address === fact.reviewed_agreement_address &&
        registration?.registryChainId === fact.reviewed_registry_chain);
    const verifiedRegistration = fact.current_registrations?.find(item =>
        item.tx === tx && item.agreement === address &&
        item.chain === `eip155:${registration?.registryChainId}`);
    const samePartnerRevision = fact.relationship === 'partner-platform' && !tx &&
        row?.protocol.safeHarborAgreement?.referencePath === fact.reviewed_reference &&
        Boolean(row?.agreementUpdatedAt && row.agreementUpdatedAt === fact.reviewed_agreement_updated_at);

    return {
        date: facts.reviewed_at.slice(0, 10),
        firstAdoption: fact.original_adoption_date,
        entity: fact.entity,
        registrationStatus: historicalRegistration ? 'superseded' : verifiedRegistration ? 'matched-registration' :
            fact.relationship === 'governance-adopted-unregistered' && !tx ? 'governance-adopted-unregistered' : 'unverified',
        needsReview: Boolean(indexedAgreement && !samePartnerRevision),
        indexedAt: row?.agreementUpdatedAt?.slice(0, 10),
        registrationUrl: fact.current_registrations?.[0]?.url,
        snapshotBounty: fact.bounty_terms
    };
}

function countsByYear(dates: Iterable<string>) {
    const counts: Record<string, number> = {};
    for (const date of dates) {
        const year = date.slice(0, 4);
        counts[year] = (counts[year] ?? 0) + 1;
    }
    return Object.fromEntries(Object.entries(counts).sort());
}

function getTvlObservation(protocol?: IndexedProtocol['protocol']) {
    const date = protocol?.tvl_updated_at;
    const timestamp = typeof date === 'string' ? Date.parse(date)
        : date && date.seconds * 1000 + date.nanoseconds / 1e6;
    if (protocol && protocol.tvl_status !== 'unavailable' && Number.isFinite(protocol.tvl) && protocol.tvl >= 0 &&
        timestamp != null && Number.isFinite(timestamp)) {
        return { usd: protocol.tvl, timestamp: new Date(timestamp).toISOString() };
    }
    return null;
}

const verified = Object.entries(adoptionFacts).filter(([, fact]) => active(fact));
const adopters = new Map(verified.filter(([, fact]) => fact.relationship !== 'product-of-another-listing')
    .map(([, fact]) => [fact.entity, fact]));
const direct = [...adopters.values()].filter(fact => fact.relationship === 'direct');
const firstDates = [...adopters.values()].flatMap(fact => fact.original_adoption_date ? [fact.original_adoption_date] : []);
const activeChainIds = [...new Set(verified.flatMap(([, fact]) => fact.active_scope_caip2)
    .filter(chain => !excludedChains.has(chain)))].sort();

function summarizeTvl(observations: Map<string, ReturnType<typeof getTvlObservation>>, indexed?: Map<string, IndexedProtocol>) {
    const exclusions = verified.flatMap(([slug]) => {
        const indexedParent = indexed?.get(slug)?.protocol.tvl_included_in;
        const parent = indexedParent ? canonicalSlug(indexedParent) : knownOverlap[slug]?.included_in;
        if (!parent || parent === slug || !observations.get(parent)) return [];
        return [{ slug, included_in: parent, evidence_url: knownOverlap[slug]?.included_in === parent
            ? knownOverlap[slug].evidence_url : null }];
    });
    const included = [...observations].flatMap(([slug, value]) =>
        value && !exclusions.some(entry => entry.slug === slug) ? [{ slug, ...value }] : []);
    const subtotal = included.reduce((sum, value) => sum + value.usd, 0);
    return {
        usd: included.length ? Math.round(subtotal * 100) / 100 : null,
        as_of: included.map(value => value.timestamp).sort()[0] ?? null,
        source: 'DeFiLlama',
        sample_size: included.length,
        included_slugs: included.map(value => value.slug),
        unavailable_slugs: [...observations].filter(([, value]) => !value).map(([slug]) => slug),
        double_count_exclusions: exclusions
    };
}

const snapshotTvl = summarizeTvl(new Map(verified.map(([slug]) => {
    const estimate = fallback[slug]?.usd;
    return [slug, estimate != null ? { usd: estimate, timestamp: tvl.as_of } : null];
})));

export async function loadPublicData() {
    const directory = await getDirectory();
    const indexed = new Map(directory.rows?.map(row => [canonicalSlug(row.id), row]));
    const maintainedTvl = summarizeTvl(new Map(verified.map(([slug]) =>
        [slug, getTvlObservation(indexed.get(slug)?.protocol)])), indexed);
    const covered = new Set([...maintainedTvl.included_slugs, ...maintainedTvl.double_count_exclusions
        .filter(entry => maintainedTvl.included_slugs.includes(entry.included_in)).map(entry => entry.slug)]);
    const missingSnapshotSlugs = snapshotTvl.included_slugs.filter(slug => !covered.has(slug));
    const source = !directory.rows ? null : missingSnapshotSlugs.length ? 'fallback' : 'firestore';
    const rows = Object.entries(adoptionFacts).map(([slug, fact]) => {
        const record = indexed.get(slug);
        const revision = agreementEvidence(slug, record);
        const { reviewed_reference, reviewed_registration_tx, reviewed_registry_chain, reviewed_agreement_updated_at, reviewed_agreement_address,
            bounty_terms, current_registrations, ...evidence } = fact;
        return { slug, ...evidence, active: active(fact), indexed: Boolean(record?.agreement),
            indexed_registration_status: record?.agreement ? revision?.registrationStatus : null,
            indexed_revision_needs_review: revision?.needsReview ?? false,
            indexed_terms_as_of: record?.agreement ? record.agreementUpdatedAt : null,
            registry_snapshot: { as_of: facts.reviewed_at, registrations: current_registrations ?? [], bounty_terms: bounty_terms ?? null } };
    });
    const statistics = {
        schema_version: 1,
        generated_at: new Date().toISOString(),
        directory: { status: directory.status, as_of: directory.asOf, reconciliation_as_of: facts.reviewed_at,
            missing_agreements: directory.missingAgreements,
            unreviewed_listings: directory.protocols?.filter(row => !adoptionFacts[canonicalSlug(row.id)]).map(row => row.id) ?? [] },
        active_adopter_definition: 'Protocols with an active Safe Harbor agreement in the verified reconciliation: active on-chain registration, published partner-platform terms, or governance approval with a deployed agreement and no verified registration.',
        active_adopters: adopters.size,
        listings: directory.protocols?.length ?? null,
        active_adopters_by_relationship: {
            direct: direct.length,
            partner_platform: [...adopters.values()].filter(fact => fact.relationship === 'partner-platform').length,
            governance_adopted_unregistered: [...adopters.values()].filter(fact => fact.relationship === 'governance-adopted-unregistered').length
        },
        first_time_adoptions_by_year: countsByYear(firstDates),
        first_time_registrations_by_year: countsByYear(direct.flatMap(fact => fact.original_adoption_date ? [fact.original_adoption_date] : [])),
        active_adopters_with_unknown_original_date: adopters.size - firstDates.length,
        active_chain_count: activeChainIds.length,
        active_chains: activeChainIds,
        chain_scope_coverage: facts.scope_coverage,
        discontinued_scope_chains: facts.discontinued_chains,
        registry_deployment_chain_count: officialRegistryChains.length,
        registry_deployment_chains: officialRegistryChains,
        registry_versions: facts.registry.versions,
        registry_deployment_source: facts.registry.source,
        additional_registry_mainnets: facts.registry.additional_mainnets,
        registry_testnets: facts.registry.testnets,
        aggregate_adopter_tvl: {
            ...(source === 'fallback' ? snapshotTvl : maintainedTvl),
            dataset: source,
        },
        firestore_adopter_tvl: { ...maintainedTvl, missing_snapshot_slugs: missingSnapshotSlugs },
        safe_harbor_rescues: rescueStats,
        adoption_records: rows
    };

    return {
        statistics,
        protocols: directory.protocols?.map(protocol => ({
            ...protocol,
            reportedTvl: source === 'fallback' ? fallback[canonicalSlug(protocol.id)]?.usd ?? null
                : getTvlObservation(protocol)?.usd ?? null
        })).sort((a, b) => (b.reportedTvl ?? -1) - (a.reportedTvl ?? -1)) ?? null
    };
}

export type PublicStats = Awaited<ReturnType<typeof loadPublicData>>['statistics'];
