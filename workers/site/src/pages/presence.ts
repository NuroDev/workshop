import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

import { DORA_INSTANCE_NAME } from '#/utils/dora.ts';

export const prerender = false;

export const GET: APIRoute = async (context) => {
	const url = new URL(context.request.url);
	url.pathname = '/socket';

	const stub = env.DORA.getByName(DORA_INSTANCE_NAME);
	const stubRequest = new Request(url, context.request);
	return stub.fetch(stubRequest);
};
