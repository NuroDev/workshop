import { zValidator } from '@hono/zod-validator';
import type { Context } from 'hono';
import { createFactory } from 'hono/factory';

import { buildCatalog } from '#/lib/catalog.ts';
import type { Device } from '#/lib/package.ts';
import { PACKAGES } from '#/packages/index.ts';
import { CatalogRequestSchema } from '#/schemas/catalog-request.schema.ts';

interface AppEnv {
	Bindings: Env;
	Variables: {
		device: Device;
	};
}

const factory = createFactory<AppEnv>();

const serveCatalog = factory.defineHandler(async (c) => {
	const { device } = c.var;
	const catalog = await buildCatalog({
		device,
		origin: new URL(c.req.url).origin,
		packages: PACKAGES,
	});

	if (catalog.isErr()) {
		// oxlint-disable-next-line no-console -- The 502 hides the cause from DSM, so the log is its only trace.
		console.error('[syno-registry] Catalog build failed', {
			error: catalog.error.message,
			package: catalog.error.packageId,
			platform: device.platform,
		});
		return c.json(
			{
				error: 'An upstream package source is unavailable',
			},
			502,
		);
	}

	return c.json(catalog.value);
});

export const app = factory
	.createApp()
	.get(
		'/',
		zValidator('query', CatalogRequestSchema, rejectInvalid),
		async (c, next) => {
			c.set('device', c.req.valid('query'));
			return next();
		},
		serveCatalog,
	)
	.post(
		'/',
		zValidator('form', CatalogRequestSchema, rejectInvalid),
		async (c, next) => {
			c.set('device', c.req.valid('form'));
			return next();
		},
		serveCatalog,
	)
	.get('/:id/:filename', async (c) => {
		const { filename, id } = c.req.param();

		const icon = PACKAGES.find((pkg) => pkg.id === id)?.icon;
		if (icon?.filename !== filename) return c.notFound();

		return c.body(icon.body, 200, {
			'Cache-Control': 'public, max-age=86400',
			'Content-Type': icon.contentType,
		});
	})
	.get('/:id/:build/:filename', async (c) => {
		const { build, filename, id } = c.req.param();

		const pkg = PACKAGES.find((candidate) => candidate.id === id);
		if (pkg?.source !== 'registry') return c.notFound();

		const spk = await pkg.openSpk({
			build,
			filename,
		});
		if (spk.isErr()) {
			// oxlint-disable-next-line no-console -- The 502 hides the cause from DSM, so the log is its only trace.
			console.error('[syno-registry] Package build failed', {
				error: spk.error.message,
				package: id,
			});
			return c.json(
				{
					error: 'An upstream package source is unavailable',
				},
				502,
			);
		}
		if (spk.value === null) return c.notFound();

		return c.body(spk.value.body, 200, {
			'Content-Length': String(spk.value.size),
			'Content-Type': 'application/octet-stream',
		});
	});

function rejectInvalid(result: { success: boolean }, c: Context): Response | undefined {
	return result.success
		? undefined
		: c.json(
				{
					error: 'Missing or malformed `arch` parameter',
				},
				400,
			);
}
