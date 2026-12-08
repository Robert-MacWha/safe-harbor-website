import { json } from '@sveltejs/kit';
import { loadPublicData } from '$lib/server/stats';

export const prerender = false;

export async function GET() {
    const { statistics } = await loadPublicData();
    return json(statistics, {
        status: statistics.directory.status === "unavailable" ? 503 : 200,
        headers: {
            'cache-control': statistics.directory.status === 'available'
                ? 'public, max-age=60, s-maxage=300, stale-if-error=86400'
                : 'no-store'
        }
    });
}
