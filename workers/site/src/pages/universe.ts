import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';

export const prerender = false;

export const GET: APIRoute = async (context) => {
	const stub = env.UNIVERSE.getByName('616');
	return stub.fetch(context.request);
};
