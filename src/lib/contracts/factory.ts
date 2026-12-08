import {
    createPublicClient, createWalletClient, custom, parseAbi, toHex, zeroAddress,
    type Address
} from 'viem';
import type { WalletState } from '@web3-onboard/core';
import type { AgreementDetailsV2 } from '$lib/firebase/types/agreementDetailsV2';
import { toV3Agreement } from '$lib/firebase/agreementDetailsV2Utils';
import { v3Deployments, validatorAbi, type V3Deployment } from './config';

export const factoryAbi = parseAbi([
    'struct Contact { string name; string contact; }',
    'struct Account { string accountAddress; uint8 childContractScope; }',
    'struct Chain { string assetRecoveryAddress; Account[] accounts; string caip2ChainId; }',
    'struct BountyTerms { uint256 bountyPercentage; uint256 bountyCapUSD; bool retainable; uint8 identity; string diligenceRequirements; uint256 aggregateBountyCapUSD; }',
    'struct AgreementDetails { string protocolName; Contact[] contactDetails; Chain[] chains; BountyTerms bountyTerms; string agreementURI; }',
    'function create(AgreementDetails details, address chainValidator, address owner, bytes32 salt) returns (address agreementAddress)'
]);

export async function connectWallet(): Promise<WalletState | null> {
    const [{ default: Onboard }, { default: injectedModule }] = await Promise.all([
        import('@web3-onboard/core'),
        import('@web3-onboard/injected-wallets')
    ]);
    const onboard = Onboard({
        wallets: [injectedModule()],
        chains: v3Deployments.map(({ chain, publicRpc }) => ({
            id: toHex(chain.id),
            rpcUrl: publicRpc,
            label: chain.name,
            token: chain.nativeCurrency.symbol
        }))
    });
    const [wallet] = await onboard.connectWallet();
    return wallet ?? null;
}

export async function unsupportedScopeChains(deployment: V3Deployment, chainIds: string[]) {
    const response = await fetch(`/api/v3/scope-chains/${deployment.chain.id}`);
    if (!response.ok) throw new Error('Could not read the V3 ChainValidator.');
    const supported = new Set<string>(await response.json());
    return chainIds.filter(id => !supported.has(id));
}

export async function deployAgreement(
    wallet: WalletState,
    deployment: V3Deployment,
    agreementDetails: AgreementDetailsV2,
    owner?: Address
) {
    const chain = deployment.chain;
    const transport = custom(wallet.provider);
    const walletClient = createWalletClient({ transport, chain });
    const publicClient = createPublicClient({ transport, chain });

    if (await walletClient.getChainId() !== chain.id) {
        throw new Error(`Switch your wallet to ${chain.name} to create the agreement.`);
    }
    const account = wallet.accounts[0]?.address;
    if (!account) throw new Error('Connect an account before creating the agreement.');
    if (owner?.toLowerCase() === zeroAddress) throw new Error('Enter a nonzero agreement owner address.');

    const details = toV3Agreement(agreementDetails);
    const scope = new Set(await publicClient.readContract({
        address: deployment.validator,
        abi: validatorAbi,
        functionName: 'getValidChains'
    }));
    const unsupported = details.chains.map(item => item.caip2ChainId).filter(id => !scope.has(id));
    if (unsupported.length) throw new Error(`The V3 ChainValidator does not accept ${unsupported.join(', ')}.`);

    const { bountyTerms } = details;
    const data = {
        ...details,
        bountyTerms: {
            ...bountyTerms,
            bountyPercentage: BigInt(bountyTerms.bountyPercentage),
            bountyCapUSD: BigInt(bountyTerms.bountyCapUSD),
            aggregateBountyCapUSD: BigInt(bountyTerms.aggregateBountyCapUSD)
        }
    };
    const salt = toHex(crypto.getRandomValues(new Uint8Array(32)));
    const { result, request } = await publicClient.simulateContract({
        address: deployment.factory,
        abi: factoryAbi,
        functionName: 'create',
        args: [data, deployment.validator, owner || account, salt],
        account
    });
    const hash = await walletClient.writeContract(request);
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    if (receipt.status !== 'success') throw new Error(`Agreement creation reverted in transaction ${hash}.`);

    return { hash, agreementAddress: result };
}
