import { error, json } from '@sveltejs/kit';
import { getProtocol } from '$lib/server/directory';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params }) => {
    const row = await getProtocol(params.slug).catch(() => error(503, 'Agreement directory temporarily unavailable'));
    if (!row) error(404, `Could not find ${params.slug}`);
    return json({ ...row.protocol, safeHarborContent: row.agreement });
};
