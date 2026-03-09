import type { Protocol } from '$lib/firebase/types/protocol.js';

export const ssr = false;

export async function load({ fetch }) {
    const protocols: Promise<Protocol[]> = fetch("/api/v1/agreements").then(r => r.json());
    return { protocols };
}
