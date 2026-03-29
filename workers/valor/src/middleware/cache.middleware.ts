import type { MatchStatus } from '@valor/database';
import type { MiddlewareHandler } from 'hono';
import { CacheTTL } from '~/constants';
import type { Context } from '~/types';

const MAPPED_CACHE_CONTROL_HEADER = {
	upcoming: `public, max-age=${CacheTTL.UPCOMING}, s-maxage=${CacheTTL.UPCOMING}, stale-while-revalidate=${CacheTTL.UPCOMING_SWR}`,
	live: 'no-store, no-cache, must-revalidate',
	completed: `public, max-age=${CacheTTL.COMPLETED}, s-maxage=${CacheTTL.COMPLETED}, stale-while-revalidate=${CacheTTL.COMPLETED_SWR}`,
} satisfies Record<MatchStatus, string>;

/**
 * Sets cache headers on the response.
 *
 * @param c - Hono context
 * @param cacheControl - Cache-Control header value
 */
function setCacheHeaders(
	c: Parameters<MiddlewareHandler<Context>>[0],
	cacheControl: string,
): void {
	c.header('Cache-Control', cacheControl);
	c.header('Vary', 'Accept-Encoding');
}

/**
 * Cache middleware for the match list endpoint.
 * Sets Cache-Control headers based on the `status` query parameter.
 *
 * - `?status=upcoming` → 5 minutes cache
 * - `?status=live` or no filter → No cache
 * - `?status=completed` → 1 hour cache
 */
export function cacheByStatusQuery(): MiddlewareHandler<Context> {
	return async (c, next) => {
		await next();

		if (!c.res.ok) return;

		const status = c.req.query('status') as MatchStatus | undefined;
		const cacheControl =
			MAPPED_CACHE_CONTROL_HEADER[
				// Live matches or unknown status should not be cached
				status ?? 'live'
			];
		setCacheHeaders(c, cacheControl);
	};
}

/**
 * Cache middleware for the match detail endpoint.
 * Sets Cache-Control headers based on the match's `status` field in the response body.
 *
 * - Completed matches → 1 hour cache
 * - Upcoming matches → 5 minutes cache
 * - Live matches → No cache
 * - 404 responses → 1 minute cache
 */
export function cacheByMatchStatus(): MiddlewareHandler<Context> {
	return async (c, next) => {
		await next();

		const responseStatus = c.res.status;

		// Cache 404 responses briefly to prevent hammering non-existent IDs
		if (responseStatus === 404) {
			setCacheHeaders(
				c,
				`public, max-age=${CacheTTL.NOT_FOUND}, s-maxage=${CacheTTL.NOT_FOUND}`,
			);
			return;
		}

		if (!c.res.ok) return;

		const status = await c.res
			.clone()
			.json<{ data: { status?: MatchStatus } }>()
			.then((json) => json.data.status ?? 'live')
			.catch(() => 'live' as const);

		setCacheHeaders(c, MAPPED_CACHE_CONTROL_HEADER[status]);
	};
}
