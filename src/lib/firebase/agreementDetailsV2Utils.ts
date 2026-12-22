import type { AgreementDetailsV2, Account, Chain, BountyTerms, Contact, ChildContractScope, IdentityRequirements } from './types/agreementDetailsV2';

export const v3AgreementCid = 'bafkreiernns2f4nv2uzvwtzjc2jboyivsu2mixz33y3xo7cvtllsuao6jy';
const ipfsViewer = 'https://ipfs.filebase.io/ipfs/';
export const v3AgreementPdf = `${ipfsViewer}${v3AgreementCid}`;

export function agreementViewer(value?: string) {
    if (!value) return undefined;
    const uri = value.trim();
    if (uri === 'https://bafybeiakxvysdvsvupqcibkpifugzwcnllzt2udjk3l4yhcix7dqxxqyp4.ipfs.w3s.link/agreement.pdf' ||
        uri === 'https://bafybeiakxvysdvsvupqcibkpifugzwcnllzt2udjk3l4yhcix7dqxxqyp4.ipfs.inbrowser.link/agreement.pdf') {
        return 'https://raw.githubusercontent.com/security-alliance/safe-harbor/abdfddb1c9de4706473f5da12dcbdd54c12e26ca/documents/agreement.pdf';
    }
    const native = uri.match(/^ipfs:\/\/(Qm[1-9A-HJ-NP-Za-km-z]{44}|b[a-z2-7]+)([/?#][^\s\\]*)?$/);
    if (native) {
        const root = `${ipfsViewer}${native[1]}`;
        const url = new URL(`${root}${native[2] ?? ''}`);
        return url.pathname === `/ipfs/${native[1]}` || url.pathname.startsWith(`/ipfs/${native[1]}/`)
            ? url.href : undefined;
    }
    try {
        const url = new URL(uri);
        if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined;
        if (url.hostname === `${v3AgreementCid}.ipfs.w3s.link`) {
            return `${v3AgreementPdf}${url.pathname}${url.search}${url.hash}`;
        }
        return url.href;
    } catch {
        return undefined;
    }
}

export function isAgreementUri(value: string) {
    const uri = value.trim();
    if (/^data:[^,]+;base64,[a-z0-9+/]+={0,2}$/i.test(uri)) return true;
    if (!/^(https?:\/\/|ipfs:\/\/|ar:\/\/)[^\s]+$/i.test(uri)) return false;
    try {
        return Boolean(new URL(uri).hostname);
    } catch {
        return false;
    }
}

function childContractScopeToNumber(scope: ChildContractScope): number {
	switch (scope) {
		case 'None':
			return 0;
		case 'ExistingOnly':
			return 1;
		case 'All':
			return 2;
		case 'FutureOnly':
			return 3;
		default:
			throw new Error(`Unknown child contract scope: ${scope}`);
	}
}

function identityToNumber(identity: IdentityRequirements): number {
	switch (identity) {
		case 'Anonymous':
			return 0;
		case 'Pseudonymous':
			return 1;
		case 'Named':
			return 2;
		default:
			throw new Error(`Unknown identity type: ${identity}`);
	}
}

export function toV3Agreement(details: AgreementDetailsV2) {
    return {
        protocolName: details.name.trim(),
        contactDetails: details.contact.map(({ name, contact }) => ({ name: name.trim(), contact: contact.trim() })),
        chains: details.chains.map(chain => ({
            assetRecoveryAddress: chain.assetRecoveryAddress.trim(),
            accounts: chain.accounts.map(account => ({
                accountAddress: account.address.trim(),
                childContractScope: childContractScopeToNumber(account.childContractScope),
            })),
            caip2ChainId: chain.caip2ChainId.trim()
        })),
        bountyTerms: {
            ...details.bountyTerms,
            aggregateBountyCapUSD: details.bountyTerms.aggregateBountyCapUSD ?? 0,
            identity: identityToNumber(details.bountyTerms.identity)
        },
        agreementURI: details.agreementURI.trim()
    };
}

export function generateAgreementJSON(details: AgreementDetailsV2): string {
    return JSON.stringify(toV3Agreement(details), null, 4);
}

export function generateAgreementTuple(details: AgreementDetailsV2): string {
    const { protocolName, contactDetails, chains, bountyTerms, agreementURI } = toV3Agreement(details);
    return JSON.stringify([
        protocolName,
        contactDetails.map(({ name, contact }) => [name, contact]),
        chains.map(chain => [
            chain.assetRecoveryAddress,
            chain.accounts.map(account => [account.accountAddress, account.childContractScope]),
            chain.caip2ChainId
        ]),
        [
            bountyTerms.bountyPercentage,
            bountyTerms.bountyCapUSD,
            bountyTerms.retainable,
            bountyTerms.identity,
            bountyTerms.diligenceRequirements,
            bountyTerms.aggregateBountyCapUSD
        ],
        agreementURI
    ], null, 4);
}

export interface AgreementForm extends Omit<AgreementDetailsV2, 'bountyTerms'> {
    bountyTerms: Omit<BountyTerms, 'bountyCapUSD' | 'bountyPercentage'> & {
        bountyCapUSD: number | undefined;
        bountyPercentage: number | undefined;
    };
}

export function createDefaultAgreementDetails(): AgreementForm {
	return {
		name: '',
		contact: [createDefaultContact()],
		chains: [createDefaultChain()],
		bountyTerms: createDefaultBountyTerms(),
		agreementURI: `ipfs://${v3AgreementCid}`
	};
}

function createDefaultBountyTerms(): AgreementForm['bountyTerms'] {
	return {
		bountyCapUSD: undefined,
		bountyPercentage: undefined,
		diligenceRequirements: '',
		identity: 'Anonymous',
		retainable: false,
		aggregateBountyCapUSD: 0
	};
}

export function createDefaultChain(): Chain {
	return {
		caip2ChainId: '',
		assetRecoveryAddress: '',
		accounts: [createDefaultAccount()]
	};
}

export function createDefaultAccount(): Account {
	return {
		name: '',
		address: '',
		childContractScope: 'All',
		children: []
	};
}

export function createDefaultContact(): Contact {
	return {
		name: '',
		contact: ''
	};
}
