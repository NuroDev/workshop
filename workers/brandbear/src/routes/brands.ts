import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { z } from 'zod';
import { db } from '~/db';
import { brands, extractions } from '~/db/schema';
import { runStaticExtraction } from '~/extract/run-static';
import { deleteCached, getCached, putCached } from '~/lib/cache';
import { canonicaliseDomain } from '~/lib/domain';
import { generateId, idPrefix } from '~/lib/id';
import { BrandResponseSchema } from '~/lib/types';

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

			await persist(response.value);
			await putCached(c.env.CACHE, canonical.value, response.value);
			await logExtraction(canonical.value, 'ok');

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

			await persist(response.value);
			await putCached(c.env.CACHE, canonical.value, response.value);
			await logExtraction(canonical.value, 'ok');

			return c.json(response.value, 200);
		},
	);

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
