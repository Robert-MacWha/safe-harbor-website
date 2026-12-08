import type { Protocol } from '$lib/firebase/types/protocol';
import type { SafeHarborAgreement } from '$lib/firebase/types/safeHarborAgreement';

const documents = 'projects/safe-harbor-d9e89/databases/(default)/documents';
const firestore = `https://firestore.googleapis.com/v1/${documents}`;

type FirestoreValue =
    | { nullValue: null }
    | { booleanValue: boolean }
    | { integerValue: string }
    | { doubleValue: number }
    | { stringValue: string }
    | { referenceValue: string }
    | { timestampValue: string }
    | { mapValue: { fields?: Record<string, FirestoreValue> } }
    | { arrayValue: { values?: FirestoreValue[] } };

interface FirestoreDocument {
    name: string;
    fields?: Record<string, FirestoreValue>;
    updateTime?: string;
}

function decode(value: FirestoreValue): unknown {
    if ('mapValue' in value) return decodeFields(value.mapValue.fields);
    if ('arrayValue' in value) return (value.arrayValue.values ?? []).map(decode);
    if ('referenceValue' in value && value.referenceValue.startsWith(documents + '/')) return {
        type: 'firestore/documentReference/1.0',
        referencePath: value.referenceValue.slice(documents.length + 1)
    };
    if ('timestampValue' in value) return {
        type: 'firestore/timestamp/1.0',
        seconds: Math.floor(Date.parse(value.timestampValue) / 1000),
        nanoseconds: Number((value.timestampValue.match(/\.(\d+)Z$/)?.[1] ?? '').padEnd(9, '0'))
    };
    if ('integerValue' in value) return Number(value.integerValue);
    return Object.values(value)[0];
}

function decodeFields(fields: FirestoreDocument['fields']) {
    return Object.fromEntries(Object.entries(fields ?? {}).map(([key, value]) => [key, decode(value)]));
}

async function readCollection(name: string): Promise<FirestoreDocument[]> {
    const records: FirestoreDocument[] = [];
    const url = new URL(`${firestore}/${name}`);
    url.searchParams.set('pageSize', '100');
    const signal = AbortSignal.timeout(7000);

    do {
        const response = await fetch(url, { signal });
        if (!response.ok) throw new Error(`Firestore ${name} returned HTTP ${response.status}`);
        const page = await response.json() as { documents?: FirestoreDocument[]; nextPageToken?: string };
        if (!page || (page.documents === undefined && Object.keys(page).length) ||
            (page.documents !== undefined && !Array.isArray(page.documents))) {
            throw new Error(`Unexpected Firestore ${name} response`);
        }
        records.push(...(page.documents ?? []));
        url.searchParams.delete('pageToken');
        if (page.nextPageToken) url.searchParams.set('pageToken', page.nextPageToken);
    } while (url.searchParams.has('pageToken'));

    return records;
}

type ProtocolDocument = Omit<Protocol, 'safeHarborContent'>;
type IndexedProtocol = {
    id: string;
    protocol: ProtocolDocument;
    agreementUpdatedAt: string | null;
    agreement?: SafeHarborAgreement;
};

function agreementPath(protocol: ProtocolDocument) {
    const path = protocol.safeHarborAgreement?.referencePath;
    return path && /^safeHarborAgreements\/[^/]+$/.test(path) ? path : null;
}

function decodeProtocol(document: FirestoreDocument): ProtocolDocument {
    return decodeFields(document.fields) as unknown as ProtocolDocument;
}

function decodeAgreement(document: FirestoreDocument) {
    const agreement = decodeFields(document.fields) as unknown as SafeHarborAgreement;
    return agreement.agreementDetails ? agreement : undefined;
}

async function readDocument(collection: string, id: string, signal: AbortSignal): Promise<FirestoreDocument | null> {
    const response = await fetch(`${firestore}/${collection}/${encodeURIComponent(id)}`, { signal });
    if (response.status === 404) return null;
    if (!response.ok) throw new Error(`Firestore ${collection} returned HTTP ${response.status}`);
    return response.json();
}

export async function getProtocol(id: string): Promise<IndexedProtocol | null> {
    if (!id || id.includes('/') || id === '.' || id === '..') return null;
    const signal = AbortSignal.timeout(7000);
    const document = await readDocument('protocols', id, signal);
    if (!document) return null;

    const protocol = decodeProtocol(document);
    const path = agreementPath(protocol);
    let agreement;
    try {
        agreement = path ? await readDocument('safeHarborAgreements', path.split('/')[1], signal) : null;
    } catch (error) {
        console.warn('Safe Harbor agreement read failed', id, error);
    }
    return {
        id,
        protocol,
        agreement: agreement ? decodeAgreement(agreement) : undefined,
        agreementUpdatedAt: agreement?.updateTime ?? null
    };
}

async function readDirectory() {
    const [protocols, agreements] = await Promise.all([
        readCollection('protocols'),
        readCollection('safeHarborAgreements')
    ]);
    const agreementByPath = new Map(agreements.map(row => [row.name.slice(documents.length + 1), row]));
    const rows: IndexedProtocol[] = protocols.filter(row => row.fields && Object.keys(row.fields).length).map(row => {
        const protocol = decodeProtocol(row);
        const path = agreementPath(protocol);
        const document = path ? agreementByPath.get(path) : undefined;
        return {
            id: row.name.split('/').at(-1)!,
            protocol,
            agreement: document ? decodeAgreement(document) : undefined,
            agreementUpdatedAt: document?.updateTime ?? null
        };
    });
    const missingAgreements = rows.filter(row => row.protocol.safeHarborAgreement && !row.agreement).map(row => row.id).sort();
    const listings = rows.flatMap(row => row.agreement && row.protocol.slug
        ? [{ id: row.id, ...row.protocol, safeHarborContent: row.agreement }] : []);

    return {
        rows,
        protocols: listings.sort((a, b) => (b.tvl ?? 0) - (a.tvl ?? 0)),
        missingAgreements,
        asOf: new Date().toISOString()
    };
}

let lastGood: Awaited<ReturnType<typeof readDirectory>> | undefined;
let pending: Promise<void> | undefined;
let retryAt = 0;
let stale = false;

export async function getDirectory() {
    if (Date.now() >= retryAt) {
        pending ??= readDirectory().then(directory => {
            lastGood = directory;
            stale = false;
            retryAt = Date.now() + 5 * 60_000;
        }).catch((error: unknown) => {
            console.warn('Safe Harbor directory refresh failed', error);
            stale = true;
            retryAt = Date.now() + 30_000;
        }).finally(() => {
            pending = undefined;
        });
    }

    if (pending) await pending;

    if (!lastGood) {
        return { rows: null, protocols: null, asOf: null, missingAgreements: [], status: 'unavailable' as const };
    }
    const status = stale ? 'stale' : lastGood.missingAgreements.length ? 'partial' : 'available';
    return { ...lastGood, status };

}
