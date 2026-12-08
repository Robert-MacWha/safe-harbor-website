import type { Account, ChildContractScope, IdentityRequirements } from '../firebase/types/agreementDetailsV2';
import { isAgreementUri, type AgreementForm } from '../firebase/agreementDetailsV2Utils';

const fieldNames = ['Protocol Name', 'Agreement URI', 'Percentage', 'Cap (USD)', 'Aggregate Cap (USD)',
    'Identity', 'Retainable', 'Diligence Requirements'] as const;
type Field = typeof fieldNames[number];
const scopes = new Map<string, ChildContractScope>([
    ['none', 'None'], ['existing only', 'ExistingOnly'], ['existingonly', 'ExistingOnly'],
    ['all', 'All'], ['future only', 'FutureOnly'], ['futureonly', 'FutureOnly']
]);
const identities = new Map<string, IdentityRequirements>([
    ['anonymous', 'Anonymous'], ['pseudonymous', 'Pseudonymous'], ['named', 'Named']
]);
const tableHeaders = {
    contact: ['name', 'contact'],
    recovery: ['chain', 'asset recovery address'],
    scope: ['chain', 'name', 'address', 'child contract scope']
};

function tableCells(line: string) {
    const cells = line.trim().split(/(?<=(?:^|[^\\])(?:\\\\)*)\|/);
    if (cells.length > 1 && cells[0] === '') cells.shift();
    if (cells.length > 1 && cells.at(-1) === '') cells.pop();
    return cells.map(cell => cell.trim().replaceAll('\\|', '|'));
}

function tableSeparator(line: string) {
    const cells = tableCells(line);
    return cells.length > 1 && cells.every(cell => /^:?-{3,}:?$/.test(cell));
}

function headerKey(cells: string[]) {
    return cells.map(cell => cell.toLowerCase()).join('|');
}

function readTable(lines: string[], header: string[]) {
    const positions = lines.flatMap((line, index) =>
        headerKey(tableCells(line)) === header.join('|') ? [index] : []);
    if (positions.length !== 1) throw new Error(`Provide one Markdown table for ${header.join(', ')}.`);

    const start = positions[0];
    if (!tableSeparator(lines[start + 1] ?? '') || tableCells(lines[start + 1]).length !== header.length) {
        throw new Error(`Invalid Markdown table separator on line ${start + 2}.`);
    }
    const rows: { cells: string[]; lineNumber: number }[] = [];
    let interrupted = false;
    for (let index = start + 2; index < lines.length; index++) {
        const line = lines[index];
        const cells = tableCells(line);
        if (Object.values(tableHeaders).some(next => next.join('|') === headerKey(cells))) break;
        if (cells.length < 2 && !line.trim().startsWith('|') && !line.trim().endsWith('|')) {
            const sectionBreak = /^\s*(?:$|#{1,6}\s|---\s*$)/.test(line);
            if ((!interrupted && !sectionBreak) || /^\s*[a-z0-9-]{3,8}:[a-zA-Z0-9_-]{1,32}(?:\s|$)/.test(line)) {
                throw new Error(`Invalid Markdown table row on line ${index + 1}.`);
            }
            interrupted = true;
            continue;
        }
        if (interrupted || cells.length !== header.length) {
            throw new Error(`Invalid or interrupted Markdown table row on line ${index + 1}.`);
        }
        rows.push({ cells, lineNumber: index + 1 });
    }
    if (!rows.length) throw new Error(`Provide a nonempty Markdown table on line ${start + 1}.`);
    return rows;
}

function readFields(lines: string[]) {
    const values = new Map<Field, string>();
    let diligence: string[] | undefined;
    for (const [index, line] of lines.entries()) {
        const match = line.trim().match(/^(?:[-*]\s+)?(?:\*\*)?([^:*]+)(?:\*\*)?:(?:\*\*)?\s*(.*)$/);
        const field = fieldNames.find(name => name.toLowerCase() === match?.[1].trim().toLowerCase());
        if (field || tableSeparator(lines[index + 1] ?? '') || /^\s*(?:\||#{1,6}\s|---\s*$)/.test(line)) {
            if (diligence) values.set('Diligence Requirements', diligence.join('\n').trim());
            diligence = undefined;
        }
        if (!field) {
            diligence?.push(line);
            continue;
        }
        if (values.has(field)) throw new Error(`Provide only one ${field} field.`);
        if (field === 'Diligence Requirements') diligence = [match![2]];
        else values.set(field, match![2]);
    }
    if (diligence) values.set('Diligence Requirements', diligence.join('\n').trim());
    return values;
}

function readNumber(fields: Map<Field, string>, field: Field, percentage = false) {
    const raw = fields.get(field) ?? '';
    const pattern = percentage ? /^\d+%?$/ : /^\$?(?:\d+|\d{1,3}(?:,\d{3})+)$/;
    const value = Number(raw.replace(/[$,%]/g, ''));
    if (!pattern.test(raw) || !Number.isSafeInteger(value) || (percentage && value > 100)) {
        throw new Error(`Provide an explicit valid ${field}.`);
    }
    return value;
}

export class SafeHarborV2Parser {
    static parse(markdown: string): { success: boolean; data?: AgreementForm; errors: string[] } {
        try {
            const lines = markdown.split(/\r?\n/);
            const fields = readFields(lines);
            const name = fields.get('Protocol Name');
            const agreementURI = fields.get('Agreement URI');
            if (!name || /^\[.*\]$/.test(name)) throw new Error('Provide an explicit Protocol Name.');
            if (!agreementURI || !isAgreementUri(agreementURI)) throw new Error('Provide an explicit valid Agreement URI.');
            const bountyPercentage = readNumber(fields, 'Percentage', true);
            const bountyCapUSD = readNumber(fields, 'Cap (USD)');
            const aggregateBountyCapUSD = readNumber(fields, 'Aggregate Cap (USD)');
            const identity = identities.get(fields.get('Identity')?.toLowerCase() ?? '');
            const retainable = fields.get('Retainable')?.toLowerCase() ?? '';
            if (!identity) throw new Error('Provide Anonymous, Pseudonymous or Named as Identity.');
            if (!/^(yes|no|true|false)$/.test(retainable)) throw new Error('Provide Yes or No as Retainable.');
            const diligenceRequirements = fields.get('Diligence Requirements');
            if (diligenceRequirements === undefined || /^\[.*\]$/.test(diligenceRequirements)) {
                throw new Error('Provide Diligence Requirements explicitly. The field can be empty.');
            }

            const contact = readTable(lines, tableHeaders.contact).map(({ cells: [name, contact], lineNumber }) => {
                if (!name || !contact) throw new Error(`Provide a name and contact value on line ${lineNumber}.`);
                return { name, contact };
            });
            const chains = readTable(lines, tableHeaders.recovery).map(({ cells: [caip2ChainId, assetRecoveryAddress], lineNumber }) => {
                if (!caip2ChainId || !assetRecoveryAddress) throw new Error(`Provide a chain and recovery address on line ${lineNumber}.`);
                return { caip2ChainId, assetRecoveryAddress, accounts: [] as Account[] };
            });
            for (const { cells: [chainId, name, address, child], lineNumber } of readTable(lines, tableHeaders.scope)) {
                const matching = chains.filter(chain => chain.caip2ChainId === chainId);
                const childContractScope = scopes.get(child.toLowerCase().replace(/\s+/g, ' '));
                if (matching.length !== 1 || !address || !childContractScope) {
                    throw new Error(`Check the chain, address and child contract scope on line ${lineNumber}.`);
                }
                matching[0].accounts.push({ name, address, childContractScope, children: [] });
            }
            if (chains.some(chain => !chain.accounts.length)) throw new Error('Every chain requires a scope account.');

            return { success: true, errors: [], data: { name, contact, chains, agreementURI, bountyTerms: {
                bountyPercentage, bountyCapUSD, aggregateBountyCapUSD, identity, diligenceRequirements,
                retainable: retainable === 'yes' || retainable === 'true'
            } } };
        } catch (error) {
            return { success: false, errors: [error instanceof Error ? error.message : 'Could not read agreement terms.'] };
        }
    }
}
