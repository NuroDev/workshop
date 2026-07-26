// @ts-check

import { serve } from './packages/nanoflare/dist/index.mjs';

const server = await serve({
	workers: [
		{
			bindings: {
				GREETING: { text: 'hi' },
			},
			compatibilityDate: '2026-06-01',
			name: 'api',
			source: `export default {
				fetch(request, env) {
					const { pathname } = new URL(request.url);
					return Response.json({ greeting: env.GREETING, path: pathname });
				},
			};`,
		},
	],
});

const runtime = server.unwrap();

const response = await fetch(new URL('/hello', runtime.url));
console.log(await response.json());

await runtime.dispose();
