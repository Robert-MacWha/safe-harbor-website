import { rescueStats } from '$lib/rescues';
import { getDirectory, getProtocol } from './directory';
import facts from './adoption-facts.json';

interface AdoptionFact {
    name: string;
    entity: string;
    relationship: 'direct' | 'partner-platform' | 'product-of-another-listing' | 'governance-adopted-unregistered';
    status: string;
    original_adoption_date: string | null;
    evidence_url: string;
    notes: string;
    reviewed_at?: string;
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
        date: (fact.reviewed_at ?? facts.reviewed_at).slice(0, 10),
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

const verified = Object.entries(adoptionFacts).filter(([, fact]) => active(fact));
const adopters = new Map(verified.filter(([, fact]) => fact.relationship !== 'product-of-another-listing')
    .map(([, fact]) => [fact.entity, fact]));
const direct = [...adopters.values()].filter(fact => fact.relationship === 'direct');
const firstDates = [...adopters.values()].flatMap(fact => fact.original_adoption_date ? [fact.original_adoption_date] : []);
const activeChainIds = [...new Set(verified.flatMap(([, fact]) => fact.active_scope_caip2)
    .filter(chain => !excludedChains.has(chain)))].sort();

export async function loadPublicData() {
    const directory = await getDirectory();
    const indexed = new Map(directory.rows?.map(row => [canonicalSlug(row.id), row]));
    const protocols = directory.protocols?.map(protocol => ({
        ...protocol,
        reportedTvl: Number.isFinite(protocol.tvl) && protocol.tvl >= 0 ? protocol.tvl : null
    })) ?? null;
    const tvl = protocols?.filter(protocol => protocol.reportedTvl !== null) ?? [];
    const aggregateTvl = tvl.reduce((sum, protocol) => sum + (protocol.reportedTvl ?? 0), 0);
    const timestamps = tvl.map(({ tvl_updated_at: date }) => typeof date === 'string' ? Date.parse(date)
        : date ? date.seconds * 1000 + date.nanoseconds / 1e6 : NaN);
    const oldest = timestamps.length && timestamps.every(Number.isFinite) ? Math.min(...timestamps) : null;
    const rows = Object.entries(adoptionFacts).map(([slug, fact]) => {
        const record = indexed.get(slug);
        const revision = agreementEvidence(slug, record);
        const { reviewed_at, reviewed_reference, reviewed_registration_tx, reviewed_registry_chain, reviewed_agreement_updated_at, reviewed_agreement_address,
            bounty_terms, current_registrations, ...evidence } = fact;
        return { slug, ...evidence, active: active(fact), indexed: Boolean(record?.agreement),
            indexed_registration_status: record?.agreement ? revision?.registrationStatus : null,
            indexed_revision_needs_review: revision?.needsReview ?? false,
            indexed_terms_as_of: record?.agreement ? record.agreementUpdatedAt : null,
            registry_snapshot: { as_of: reviewed_at ?? facts.reviewed_at, registrations: current_registrations ?? [], bounty_terms: bounty_terms ?? null } };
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
            usd: aggregateTvl > 0 ? aggregateTvl : null,
            as_of: oldest === null ? null : new Date(oldest).toISOString(),
            source: 'DeFiLlama',
            dataset: protocols === null ? null : 'firestore',
            sample_size: tvl.length,
            included_slugs: tvl.map(protocol => protocol.id),
            unavailable_slugs: protocols?.filter(protocol => protocol.reportedTvl === null).map(protocol => protocol.id) ?? [],
            double_count_exclusions: []
        },
        safe_harbor_rescues: rescueStats,
        adoption_records: rows
    };

    return { statistics, protocols };
}
