import { error, json } from '@sveltejs/kit';
import { getDirectory } from '$lib/server/directory';

export async function GET() {
    const directory = await getDirectory();
    if (!directory.protocols) error(503, 'Agreement directory temporarily unavailable');
    return json(directory.protocols.map(({ id, ...protocol }) => protocol));
}
