import { createFileRoute } from '@tanstack/react-router';
import { env } from 'cloudflare:workers';
import { eq } from 'drizzle-orm';

import { db } from '#db/index';
import * as schema from '#db/schema/index';
import { verifyDownloadToken } from '#lib/data-export';

export const Route = createFileRoute('/api/export/$token')({
	server: {
		handlers: {
			GET: async ({ params }) => {
				const { token } = params;

				const verified = await verifyDownloadToken(env.BETTER_AUTH_SECRET, token);
				if (!verified) return new Response('Not found', { status: 404 });

				const [row] = await db.client
					.select({
						expiresAt: schema.dataExport.expiresAt,
						id: schema.dataExport.id,
						r2Key: schema.dataExport.r2Key,
						status: schema.dataExport.status,
					})
					.from(schema.dataExport)
					.where(eq(schema.dataExport.downloadToken, token))
					.limit(1);

				if (!row) return new Response('Not found', { status: 404 });
				if (row.id !== verified.exportId)
					return new Response('Not found', { status: 404 });
				if (row.status !== 'ready')
					return new Response('Not found', { status: 404 });
				if (row.expiresAt.getTime() < Date.now())
					return new Response('Not found', { status: 404 });
				if (!row.r2Key) {
					console.warn('[data-export] Ready export has no R2 key', {
						exportId: row.id,
					});
					return new Response('Not found', { status: 404 });
				}

				const object = await env.BLOB_ASSETS.get(row.r2Key);
				if (!object) {
					console.warn('[data-export] Ready export zip missing from R2', {
						exportId: row.id,
						r2Key: row.r2Key,
					});
					return new Response('Not found', { status: 404 });
				}

				return new Response(object.body, {
					headers: {
						'cache-control': 'private, no-store',
						'content-disposition': `attachment; filename="${row.id}.zip"`,
						'content-type': 'application/zip',
					},
				});
			},
		},
	},
});
