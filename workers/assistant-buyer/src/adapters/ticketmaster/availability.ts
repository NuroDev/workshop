import { Result } from 'better-result';
import {
	type AdapterContext,
	type AdapterError,
	BlockedError,
	FetchError,
	QueuedError,
	type StockSnapshot,
} from '~/adapters/types';
import { randomUserAgent } from '~/utils/fetch';

/**
 * Best-effort availability probe for Ticketmaster event pages.
 *
 * Ticketmaster's WAF (Akamai / Imperva / PerimeterX) blocks direct Workers
 * fetches aggressively, and Queue-it fronts most high-demand drops. This
 * implementation fetches the event HTML and:
 *   - Returns `BlockedError` on HTTP 403 or captcha wall.
 *   - Returns `QueuedError` on detected Queue-it interstitial.
 *   - Returns `StockSnapshot` by parsing the inline `__NEXT_DATA__` blob
 *     (`availabilityStatus: AVAILABLE`).
 *
 * Even on a "successful" probe, the realistic path is *notify-only*. Full
 * auto-checkout from a Worker is intentionally out of scope — see
 * `src/utils/browser.ts` for the Browser Rendering escalation path, which
 * is not enabled by default.
 */
export async function checkStock(
	ctx: AdapterContext,
): Promise<Result<StockSnapshot, AdapterError>> {
	let response: Response;
	try {
		response = await ctx.fetch(ctx.product.url, {
			headers: {
				Accept: 'text/html,application/xhtml+xml',
				'Accept-Language': 'en-US,en;q=0.9',
				'Sec-Fetch-Dest': 'document',
				'Sec-Fetch-Mode': 'navigate',
				'Sec-Fetch-Site': 'none',
				'User-Agent': randomUserAgent(),
			},
			redirect: 'follow',
		});
	} catch (err) {
		return Result.err(
			new FetchError({
				message: err instanceof Error ? err.message : 'fetch failed',
			}),
		);
	}

	if (response.status === 403)
		return Result.err(
			new BlockedError({
				hint: 'Ticketmaster WAF denied the request (likely IP reputation — Cloudflare IPs are often on TM blocklists)',
				message: 'Ticketmaster returned HTTP 403',
			}),
		);

	if (!response.ok)
		return Result.err(
			new FetchError({
				message: `Ticketmaster returned HTTP ${response.status}`,
				status: response.status,
			}),
		);

	const body = await response.text();

	if (body.includes('queue-it') || body.includes('queueittoken'))
		return Result.err(
			new QueuedError({ message: 'Ticketmaster Queue-it interstitial detected' }),
		);
	if (
		body.includes('captcha-delivery') ||
		body.includes('px-captcha') ||
		body.includes('Access Denied')
	)
		return Result.err(
			new BlockedError({
				hint: 'captcha wall',
				message: 'Ticketmaster served a captcha / denial challenge',
			}),
		);

	const matchNext = body.match(/<script id="__NEXT_DATA__"[^>]*>([^<]+)<\/script>/);
	const availability = (() => {
		if (!matchNext?.[1]) return undefined;
		try {
			const parsed = JSON.parse(matchNext[1]) as unknown;
			const json = JSON.stringify(parsed);
			if (json.includes('"availabilityStatus":"AVAILABLE"')) return 'AVAILABLE';
			if (json.includes('"availabilityStatus":"SOLD_OUT"')) return 'SOLD_OUT';
			if (json.includes('"availabilityStatus":"OFFSALE"')) return 'OFFSALE';
			return undefined;
		} catch {
			return undefined;
		}
	})();

	const titleMatch = body.match(/<title[^>]*>([^<]+)<\/title>/);

	const snapshot: StockSnapshot = {
		inStock: availability === 'AVAILABLE',
		observedAt: Date.now(),
		title: titleMatch?.[1]?.trim(),
	};
	return Result.ok(snapshot);
}
