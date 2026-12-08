import { createPublicClient, http } from 'viem';
import { validatorAbi } from '$lib/contracts/config';
import type { V3Deployment } from '$lib/contracts/config';

export function readScopeChains(deployment: V3Deployment) {
    const client = createPublicClient({
        chain: deployment.chain,
        transport: http(deployment.publicRpc, { timeout: 5_000, retryCount: 0 })
    });
    return client.readContract({
        address: deployment.validator,
        abi: validatorAbi,
        functionName: 'getValidChains'
    });
}
