import { parse } from 'yaml';

type Tokens = Array<Record<string, string | number>>;

export interface Rescue {
    protocol: string;
    whitehat: string;
    date: string;
    chain: number;
    value?: number;
    value_tokens?: Tokens;
    report?: string;
    note?: string;
    whitehat_transactions?: string[];
    recovery_transactions?: string[];
    safe_harbor: boolean;
    incident_id?: string;
    return_date?: string;
    incident_timestamp?: string;
    first_return_timestamp?: string;
    classification?: 'confirmed_safe_harbor' | 'confirmed_program_accounting_bounty_waived';
    gross_usd?: number;
    returned_usd?: number;
    bounty_usd?: number;
    net_usd?: number;
    bounty_method?: string;
    returned_tokens?: Tokens;
    bounty_tokens?: Tokens;
    bounty_transactions?: string[];
}

const files = import.meta.glob<string>('../routes/whitehats/rescues/*.yaml', {
    eager: true,
    import: 'default',
    query: '?raw'
});

export const rescues = Object.values(files).map(raw => parse(raw) as Rescue | null)
    .filter((rescue): rescue is Rescue => rescue !== null)
    .sort((a, b) => b.date.localeCompare(a.date));

export const safeHarborRescues = rescues.filter(rescue => rescue.classification === 'confirmed_safe_harbor');
export const otherRescues = rescues.filter(rescue => !rescue.safe_harbor);

function summarize(operations: Rescue[]) {
    function total(key: 'gross_usd' | 'returned_usd' | 'bounty_usd' | 'net_usd') {
        if (operations.some(rescue => !Number.isFinite(rescue[key]))) return null;
        return operations.reduce((cents, rescue) => cents + Math.round(rescue[key]! * 100), 0) / 100;
    }

    return {
        incidents: new Set(operations.map(rescue => rescue.incident_id)).size,
        operations: operations.length,
        gross_usd: total('gross_usd'),
        returned_usd: total('returned_usd'),
        bounty_usd: total('bounty_usd'),
        net_usd: total('net_usd')
    };
}

export const rescueStats = {
    valuation: 'USD at incident-date prices',
    cumulative: summarize(safeHarborRescues),
    annual: Object.fromEntries([...new Set(safeHarborRescues.map(rescue => rescue.date.slice(0, 4)))].sort()
        .map(year => [year, summarize(safeHarborRescues.filter(rescue => rescue.date.startsWith(year)))])),
    program_associated_operations: rescues.filter(rescue =>
        rescue.classification === 'confirmed_program_accounting_bounty_waived').length
};
