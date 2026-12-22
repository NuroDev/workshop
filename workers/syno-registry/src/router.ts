import type { Hook } from '@hono/zod-validator';
import { zValidator } from '@hono/zod-validator';
import { Hono } from 'hono';
import type { Env as HonoEnv } from 'hono';
import { z } from 'zod';

import { buildCatalog } from '#/lib/catalog.ts';
import { PACKAGES } from '#/packages/index.ts';

const PACKAGES_BY_ID = new Map(PACKAGES.map((pkg) => [pkg.id, pkg]));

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
				device: query,
				origin: new URL(c.req.url).origin,
				packages: PACKAGES,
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
				device: form,
				origin: new URL(c.req.url).origin,
				packages: PACKAGES,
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

	/** Serves the icon a package's catalog `thumbnail` points at. */
	.get('/:id/:filename', (c) => {
		const { filename, id } = c.req.param();
		const icon = PACKAGES_BY_ID.get(id)?.icon;
		if (!icon || icon.filename !== filename) return c.notFound();

		return c.body(icon.body, 200, {
			'Cache-Control': 'public, max-age=86400',
			'Content-Type': icon.type,
		});
	})

	/**
	 * Serves an `.spk` this Worker builds itself, for a package that publishes
	 * none. The package's catalog `link` points here.
	 */
	.get('/:id/:release/:filename', async (c) => {
		const { filename, id, release } = c.req.param();
		const download = PACKAGES_BY_ID.get(id)?.download;
		if (!download) return c.notFound();

		const spk = await download({ filename, release });
		if (spk.isErr()) {
			console.error('[syno-registry] Package build failed', {
				error: spk.error.message,
				package: id,
			});

			return c.json(
				{
					error: 'Package release unavailable',
				},
				502,
			);
		}

		if (!spk.value)
			return c.json(
				{
					error: 'Not a current release. Refresh Package Center.',
				},
				404,
			);

		return c.body(spk.value.body, 200, {
			'Content-Length': String(spk.value.size),
			'Content-Type': 'application/octet-stream',
		});
	});
