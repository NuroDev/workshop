import { createFileRoute } from '@tanstack/react-router';
import { env } from 'cloudflare:workers';

export const Route = createFileRoute('/api/avatar/$')({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const url = new URL(request.url);

				const key = url.pathname.replace('/api/avatar/', '');
				if (!key)
					return new Response('Not found', {
						status: 404,
					});

				const object = await env.BLOB_ASSETS.get(key);
				if (!object)
					return new Response('Not found', {
						status: 404,
					});

				return new Response(object.body, {
					headers: {
						'cache-control': 'public, max-age=31536000, immutable',
						'content-type':
							object.httpMetadata?.contentType ??
							'application/octet-stream',
					},
				});
			},
		},
	},
});
