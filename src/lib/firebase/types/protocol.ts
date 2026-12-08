import type { SafeHarborAgreement } from "./safeHarborAgreement";

export interface Protocol {
    name: string;
    website: string;
    slug: string;
    icon: string;
    tvl: number;
    tvl_updated_at?: { seconds: number; nanoseconds: number } | string;
    tvl_status?: 'observed' | 'unavailable';
    tvl_included_in?: string;
    category: string;
    contactDetails: string;
    bugBounty?: string;

    safeHarborAgreement?: { type: string; referencePath: string };
    safeHarborContent: SafeHarborAgreement;
}
