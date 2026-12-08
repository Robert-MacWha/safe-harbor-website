import { error, json } from '@sveltejs/kit';
import { readScopeChains } from '$lib/server/v3-chain-validator';
import { v3Deployments } from '$lib/contracts/config';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ params }) => {
    const deployment = v3Deployments.find(item => String(item.chain.id) === params.chainId);
    if (!deployment) error(404, 'V3 deployment network unavailable');

    try {
        return json(await readScopeChains(deployment), {
            headers: { 'cache-control': 'public, max-age=60, s-maxage=60' }
        });
    } catch (cause) {
        console.warn('V3 ChainValidator read failed', deployment.chain.id, cause);
        error(503, 'V3 ChainValidator temporarily unavailable');
    }
};
