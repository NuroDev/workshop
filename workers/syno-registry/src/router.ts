import type { Hook } from '@hono/zod-validator';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import type { Env as HonoEnv } from 'hono';
import { z } from 'zod';

// Package Center renders `thumbnail` in the browser, so any image URL works.
// Tailscale's own `PACKAGE_ICON.PNG` only exists inside the SPK and they
// publish no logo file to link to, hence this stand-in: the 3x3 dot grid their
// mark is built from.
import iconSvg from '#/assets/tailscale.svg?raw';
import { buildCatalog } from '#/lib/catalog.ts';
import { openRexSpk, REX_ICON } from '#/lib/rex.ts';

/** DSM 7.0's first build number, the boundary Tailscale builds against. */
const DSM_7_BUILD = 40_000;

/**
 * A DSM version or build number. Package Center sends both as decimal strings,
 * and the protocol requires neither, so anything unreadable is treated as
 * absent rather than rejected.
 */
const DsmNumberSchema = z.preprocess((value) => {
	const parsed = Number(value);
	return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
}, z.number().optional());

/**
 * The catalog request. Package Center also sends `language`, `minor`,
 * `timezone`, `unique` and `package_update_channel`, which this registry has
 * no use for. Every package is described in one language, on the stable
 * channel.
 *
 * `major` is sent by every DSM version seen in the wild, but it is optional in
 * the protocol, hence the fall back to the firmware build number.
 */
const CatalogParamsSchema = z
	.object({
		arch: z.string().trim().min(1),
		build: DsmNumberSchema,
		major: DsmNumberSchema,
	})
	.transform(({ arch, build, major }) => ({
		major: major ?? ((build ?? 0) >= DSM_7_BUILD ? 7 : 6),
		platform: arch,
	}));

const defaultZValidatorHook: Hook<unknown, HonoEnv, string> = (
	result,
	c,
): Response | void => {
	if (!result.success)
		return c.json(
			{
				error: 'Missing or malformed `arch` parameter',
			},
			400,
		);
};

export const app = new Hono<{ Bindings: Env }>()
	/**
	 * Package Center sends its catalog request as either a GET with a query string
	 * or a form POST, carrying the same parameters each way, so the two routes
	 * differ only in which validator target they read.
	 */
	.get(
		'/',
		zValidator('query', CatalogParamsSchema, defaultZValidatorHook),
		async (c) => {
			const query = c.req.valid('query');

			const catalog = await buildCatalog({
				major: query.major,
				origin: new URL(c.req.url).origin,
				platform: query.platform,
			});
			if (catalog.isErr()) {
				console.error('[syno-registry] Catalog build failed', {
					error: catalog.error.message,
					platform: query.platform,
				});

				return c.json(
					{
						error: 'Package index unavailable',
					},
					502,
				);
			}

			return c.json(catalog.value);
		},
	)
	.post(
		'/',
		zValidator('form', CatalogParamsSchema, defaultZValidatorHook),
		async (c) => {
			const form = c.req.valid('form');

			const catalog = await buildCatalog({
				major: form.major,
				origin: new URL(c.req.url).origin,
				platform: form.platform,
			});
			if (catalog.isErr()) {
				console.error('[syno-registry] Catalog build failed', {
					error: catalog.error.message,
					platform: form.platform,
				});

				return c.json(
					{
						error: 'Package index unavailable',
					},
					502,
				);
			}

			return c.json(catalog.value);
		},
	)

	/** Serves the icon Tailscale's catalog entry's `thumbnail` points at. */
	.get('/icon.svg', (c) =>
		c.body(iconSvg, 200, {
			'Cache-Control': 'public, max-age=86400',
			'Content-Type': 'image/svg+xml',
		}),
	)

	/** Serves the icon Rex's catalog entry's `thumbnail` points at. */
	.get('/rex/icon.png', (c) =>
		c.body(REX_ICON, 200, {
			'Cache-Control': 'public, max-age=86400',
			'Content-Type': 'image/png',
		}),
	)

	/**
	 * Serves the SPK a Rex catalog entry's `link` points at, built on the fly
	 * around Superlogical's release archive. Rex publishes no SPK of its own.
	 */
	.get('/rex/:commit/:filename', async (c) => {
		const spk = await openRexSpk(c.req.param());
		if (spk.isErr()) {
			console.error('[syno-registry] Rex package build failed', {
				error: spk.error.message,
			});

			return c.json(
				{
					error: 'Rex release unavailable',
				},
				502,
			);
		}

		if (!spk.value)
			return c.json(
				{
					error: 'Not the current Rex release. Refresh Package Center.',
				},
				404,
			);

		return c.body(spk.value.body, 200, {
			'Content-Length': String(spk.value.size),
			'Content-Type': 'application/octet-stream',
		});
	});
