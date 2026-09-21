import { sValidator } from '@hono/standard-validator';
import { HTTPException } from 'hono/http-exception';
import * as v from 'valibot';

import { channel as github } from './channels/github.channel';
import { ArtifactMetadataSchema, DownloadParamsSchema } from './schemas/artifacts';
import { getConfigSchema } from './schemas/config';
import { factory } from './utils/hono';

const app = factory
	.createApp()
	.get('/schema.json', (c) => c.json(getConfigSchema()))
	.get('/health', (c) => c.json({ ok: true }))
	.get(
		'/reproductions/:token',
		sValidator('param', DownloadParamsSchema),
		async (c) => {
			const { token } = c.req.valid('param');
			const object = await c.env.REPRODUCTIONS.get(`reproductions/${token}`);
			if (!object) return c.notFound();

			const metadata = v.safeParse(ArtifactMetadataSchema, object.customMetadata);
			if (!metadata.success || metadata.output.expiresAt <= Date.now()) {
				await object.body.cancel();
				return c.notFound();
			}

			return new Response(object.body, {
				headers: {
					'Cache-Control': 'private, no-store',
					'Content-Disposition': `attachment; filename="reproduction${metadata.output.issueNumber ? `-${metadata.output.issueNumber}` : ''}.tar.gz"`,
					'Content-Type': 'application/gzip',
					'X-Content-Type-Options': 'nosniff',
				},
			});
		},
	)
	.route('/channels/github', github.route())
	.onError((error, c) => {
		if (error instanceof HTTPException) {
			return c.text('Invalid payload', error.status);
		}

		return c.text('Factory request failed; retry delivery.', 500);
	});

export default app;
