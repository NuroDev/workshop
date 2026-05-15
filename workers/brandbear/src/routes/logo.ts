import { createRoute, OpenAPIHono } from '@hono/zod-openapi';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '~/db';
import { brandAssets } from '~/db/schema';
import { canonicaliseDomain } from '~/lib/domain';

const Params = z.object({
	domain: z.string().min(1),
});

// Asset keys are deterministic: `brands/<domain>/<kind>/<sha256>.<ext>`. The
// route param is a wildcard, so we have to validate the shape before handing
// it to R2 — otherwise any caller could probe arbitrary object keys.
const ASSET_KEY_PATTERN = /^brands\/[^/]+\/[a-z]+\/[\da-f]{64}\.[a-z]+$/;

const Query = z.object({
	kind: z.enum(['icon', 'logo', 'mark', 'symbol']).optional(),
});

export const logoRoutes = new OpenAPIHono<{ Bindings: Env }>()
	.openapi(
		createRoute({
			description: 'Redirect to the best logo asset for the given domain.',
			method: 'get',
			path: '/brands/{domain}/logo',
			request: {
				params: Params,
				query: Query,
			},
			responses: {
				302: {
					description: 'Redirect to asset',
				},
				400: {
					description: 'Invalid domain',
				},
				404: {
					description: 'No asset on file',
				},
			},
		}),
		async (c) => {
			const canonical = canonicaliseDomain(c.req.param('domain'));
			if (canonical.isErr()) return c.text('invalid domain', 400);

			const kind = c.req.query('kind') ?? 'logo';

			const filters = [eq(brandAssets.brandDomain, canonical.value)];
			if (
				kind === 'icon' ||
				kind === 'logo' ||
				kind === 'mark' ||
				kind === 'symbol'
			) {
				filters.push(eq(brandAssets.kind, kind));
			}

			const asset = await db.client
				.select()
				.from(brandAssets)
				.where(and(...filters))
				.limit(1)
				.then((rows) => rows[0]);
			if (!asset) return c.text('no asset on file', 404);

			const url = `${c.env.PUBLIC_ORIGIN.replace(/\/$/, '')}/v1/assets/${asset.r2Key}`;
			return c.redirect(url, 302);
		},
	)
	.openapi(
		createRoute({
			description: 'Serve a stored brand asset from R2.',
			method: 'get',
			path: '/assets/{key+}',
			request: {
				params: z.object({
					key: z.string().min(1),
				}),
			},
			responses: {
				200: {
					description: 'Asset bytes',
				},
				404: {
					description: 'Not found',
				},
			},
		}),
		async (c) => {
			const key = c.req.param('key');
			if (!key || !ASSET_KEY_PATTERN.test(key)) return c.text('not found', 404);

			const object = await c.env.ASSETS_BUCKET.get(key);
			if (!object) return c.text('not found', 404);

			const headers = new Headers();
			object.writeHttpMetadata(headers);
			headers.set('cache-control', 'public, max-age=86400, immutable');
			return new Response(object.body, {
				headers,
			});
		},
	);
