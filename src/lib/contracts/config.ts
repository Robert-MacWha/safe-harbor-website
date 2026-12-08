import { parseAbi } from 'viem';
import { base, bsc, mainnet, polygon } from 'viem/chains';

const addresses = {
    factory: '0xcf317fE605397bC3fae6DAD06331aE5154F277fF',
    registry: '0x326733493E143b8904716E7A64A9f4fb6A185a2c',
    validator: '0xd01C76ccE414d9B0a294abAFD94feD2e0B88675D'
} as const;

export const v3Deployments = [
    { chain: mainnet, publicRpc: 'https://mainnet.gateway.tenderly.co' },
    { chain: bsc, publicRpc: 'https://bnb.gateway.tenderly.co' },
    { chain: polygon, publicRpc: 'https://polygon.gateway.tenderly.co' },
    { chain: base, publicRpc: 'https://base.gateway.tenderly.co' }
].map(deployment => ({ ...deployment, ...addresses }));

export const validatorAbi = parseAbi(['function getValidChains() view returns (string[])']);
export type V3Deployment = (typeof v3Deployments)[number];
