import { error } from '@sveltejs/kit';
import { getProtocol } from '$lib/server/directory';
import { agreementEvidence } from '$lib/server/stats';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ params }) => {
    const row = await getProtocol(params.slug).catch(() => error(503, 'Agreement directory temporarily unavailable'));
    if (!row) error(404, `Could not find ${params.slug}`);
    if (!row.agreement) error(503, 'Indexed agreement temporarily unavailable');

    return {
        id: row.id,
        protocol: { ...row.protocol, safeHarborContent: row.agreement },
        adoption: agreementEvidence(params.slug, row)
    };
};
