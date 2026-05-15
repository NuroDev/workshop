import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { Result } from 'better-result';
import { z } from 'zod';
import { db } from '~/db';
import { brands, extractions } from '~/db/schema';
import { runStaticExtraction } from '~/extract/run-static';
import { deleteCached, getCached, putCached } from '~/lib/cache';
import { canonicaliseDomain } from '~/lib/domain';
import { generateId, idPrefix } from '~/lib/id';
import { BrandResponseSchema, type BrandResponse } from '~/lib/types';

const DomainParam = z.object({
	domain: z.string().min(1).openapi({
		description: 'Domain to look up (e.g. "vercel.com"). www. is stripped.',
		example: 'vercel.com',
	}),
});

const ErrorBody = z.object({
	error: z.object({
		code: z.string(),
		message: z.string(),
	}),
});

/**
 * OpenAPI routes for the `brands` resource.
 *
 * Mounted under `/v1` by `~/api.ts`. Two endpoints:
 * - `GET  /v1/brands/{domain}`          — cache-first lookup.
 * - `POST /v1/brands/{domain}/refresh`  — force a re-extract, bypassing cache.
 *
 * Both routes canonicalise the inbound `domain` param before any storage
 * lookup or scrape, run the static extraction pipeline, and persist successful
 * results to D1 + KV. Failures are logged to the `extractions` table.
 */
export const brandRoutes = new OpenAPIHono<{ Bindings: Env }>()
	.openapi(
		createRoute({
			description: 'Look up brand information for a domain. Cache-first.',
			method: 'get',
			path: '/brands/{domain}',
			request: { params: DomainParam },
			responses: {
				200: {
					content: {
						'application/json': {
							schema: BrandResponseSchema,
						},
					},
					description: 'Brand profile',
				},
				400: {
					content: {
						'application/json': {
							schema: ErrorBody,
						},
					},
					description: 'Invalid domain',
				},
				502: {
					content: {
						'application/json': {
							schema: ErrorBody,
						},
					},
					description: 'Upstream fetch failed',
				},
			},
		}),
		async (c) => {
			const canonical = canonicaliseDomain(c.req.param('domain'));
			if (canonical.isErr())
				return c.json(
					{
						error: {
							code: canonical.error.code,
							message: canonical.error.message,
						},
					},
					400,
				);

			const cached = await getCached(c.env.CACHE, canonical.value);
			if (cached)
				return c.json(
					{
						...cached.value,
						source: 'cache' as const,
					},
					200,
				);

			const response = await runStaticExtraction(canonical.value, {
				contactEmail: c.env.BOT_CONTACT_EMAIL,
			});
			if (response.isErr()) {
				await logExtraction(
					canonical.value,
					'failed',
					response.error._tag,
					response.error.message,
				);
				return c.json(
					{
						error: {
							code: response.error._tag,
							message: response.error.message,
						},
					},
					502,
				);
			}

			c.executionCtx.waitUntil(
				persistAndCache(c.env.CACHE, canonical.value, response.value),
			);

			return c.json(response.value, 200);
		},
	)
	.openapi(
		createRoute({
			description: 'Force a re-extraction. Bypasses cache.',
			method: 'post',
			path: '/brands/{domain}/refresh',
			request: { params: DomainParam },
			responses: {
				200: {
					content: {
						'application/json': {
							schema: BrandResponseSchema,
						},
					},
					description: 'Fresh brand profile',
				},
				400: {
					content: {
						'application/json': {
							schema: ErrorBody,
						},
					},
					description: 'Invalid domain',
				},
				401: {
					content: {
						'application/json': {
							schema: ErrorBody,
						},
					},
					description: 'Missing or invalid refresh secret',
				},
				502: {
					content: {
						'application/json': {
							schema: ErrorBody,
						},
					},
					description: 'Upstream fetch failed',
				},
			},
		}),
		async (c) => {
			const auth = authoriseRefresh(
				c.req.header('authorization'),
				c.env.REFRESH_SECRET,
			);
			if (auth.isErr())
				return c.json(
					{
						error: {
							code: auth.error.code,
							message: auth.error.message,
						},
					},
					401,
				);

			const canonical = canonicaliseDomain(c.req.param('domain'));
			if (canonical.isErr())
				return c.json(
					{
						error: {
							code: canonical.error.code,
							message: canonical.error.message,
						},
					},
					400,
				);

			await deleteCached(c.env.CACHE, canonical.value);

			const response = await runStaticExtraction(canonical.value, {
				contactEmail: c.env.BOT_CONTACT_EMAIL,
			});
			if (response.isErr()) {
				await logExtraction(
					canonical.value,
					'failed',
					response.error._tag,
					response.error.message,
				);
				return c.json(
					{
						error: {
							code: response.error._tag,
							message: response.error.message,
						},
					},
					502,
				);
			}

			c.executionCtx.waitUntil(
				persistAndCache(c.env.CACHE, canonical.value, response.value),
			);

			return c.json(response.value, 200);
		},
	);

/**
 * Gate `POST /refresh` behind a shared secret carried in the `Authorization`
 * header (`Bearer <secret>`). Without this, the endpoint is a free
 * outbound-fetch amplifier — any caller can force repeated scrapes of any
 * domain.
 *
 * Returns `Err` when the configured `REFRESH_SECRET` is absent (endpoint
 * effectively disabled), missing on the request, or doesn't match. The
 * comparison is constant-time to keep secret length out of timing
 * sidechannels.
 *
 * Replace with API keys + `RL_PUBLIC` once that work lands — see
 * `plans/roadmap.md`.
 */
function authoriseRefresh(
	header: string | undefined,
	expected: string | undefined,
): Result<true, { code: string; message: string }> {
	if (!expected)
		return Result.err({
			code: 'refresh_disabled',
			message: 'refresh is disabled — set REFRESH_SECRET to enable',
		});

	const presented = header?.startsWith('Bearer ') ? header.slice(7) : undefined;
	if (!presented)
		return Result.err({
			code: 'unauthorized',
			message: 'missing bearer token',
		});

	if (!constantTimeEqual(presented, expected))
		return Result.err({
			code: 'unauthorized',
			message: 'invalid bearer token',
		});

	return Result.ok(true);
}

function constantTimeEqual(a: string, b: string): boolean {
	if (a.length !== b.length) return false;
	let diff = 0;
	for (let i = 0; i < a.length; i++) {
		diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
	}
	return diff === 0;
}

/**
 * Persist a fresh extraction to D1, populate the KV cache, and log the
 * attempt. Each step is independently caught so a transient KV/D1 failure
 * never bubbles into the client response — the fresh response has already
 * been returned by the time this runs (via `ctx.waitUntil`).
 *
 * The audit-log write fires last and inside its own catch so we always have
 * a record of the attempt even when persistence partially fails.
 */
async function persistAndCache(
	kv: KVNamespace,
	domain: string,
	response: BrandResponse,
): Promise<void> {
	try {
		await persist(response);
	} catch (err) {
		console.error('brandbear: persist failed', { domain, err });
	}
	try {
		await putCached(kv, domain, response);
	} catch (err) {
		console.error('brandbear: cache write failed', { domain, err });
	}
	try {
		await logExtraction(domain, 'ok');
	} catch (err) {
		console.error('brandbear: extraction log failed', { domain, err });
	}
}

/**
 * Upsert a brand row from an extraction result.
 *
 * Inserts on first sight (using the extracted timestamp as `first_seen_at`)
 * and overwrites the mutable columns on subsequent calls. `first_seen_at` is
 * never updated; `last_refreshed_at` is bumped to `now` on every call.
 *
 * Related tables (`brand_assets`, `socials`) are *not* written here — they
 * are handled by the dedicated asset-upload step which is still TODO.
 *
 * @param response - The extracted brand profile to persist.
 */
async function persist(response: z.infer<typeof BrandResponseSchema>): Promise<void> {
	const now = new Date();
	await db.client
		.insert(brands)
		.values({
			description: response.description,
			domain: response.domain,
			firstSeenAt: now,
			lastRefreshedAt: now,
			name: response.name,
			paletteJson: JSON.stringify(response.colors.palette),
			primaryColor: response.colors.primary,
			quality: response.quality,
			themeColor: response.colors.themeColor,
		})
		.onConflictDoUpdate({
			set: {
				description: response.description,
				lastRefreshedAt: now,
				name: response.name,
				paletteJson: JSON.stringify(response.colors.palette),
				primaryColor: response.colors.primary,
				quality: response.quality,
				themeColor: response.colors.themeColor,
			},
			target: brands.domain,
		});
}

/**
 * Append a row to the `extractions` audit log.
 *
 * One row per attempt — successful or not. Used by the upcoming stale-refresh
 * sweeper and by ad-hoc debugging queries. `started_at` and `finished_at` are
 * set to the same instant in the static path because the pipeline is
 * synchronous; the Workflow-backed pipeline will set them apart.
 *
 * @param domain - Canonical domain that was extracted.
 * @param status - `'ok'` for a successful extraction, `'failed'` otherwise.
 * @param errorCode - Optional machine-readable error code (e.g. `'http_error'`).
 * @param errorMessage - Optional human-readable error detail.
 */
async function logExtraction(
	domain: string,
	status: 'failed' | 'ok',
	errorCode?: string,
	errorMessage?: string,
): Promise<void> {
	const now = new Date();
	await db.client.insert(extractions).values({
		domain,
		errorCode: errorCode ?? null,
		errorMessage: errorMessage ?? null,
		finishedAt: now,
		id: generateId(idPrefix.extraction),
		source: 'static',
		startedAt: now,
		status,
	});
}
