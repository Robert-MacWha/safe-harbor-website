import { loadPublicData } from '$lib/server/stats';

export async function load() {
    const { statistics } = await loadPublicData();
    return { statistics };
}
