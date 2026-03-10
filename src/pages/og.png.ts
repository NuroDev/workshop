import type { APIRoute } from 'astro';
import { OGHome } from '~/components/OpenGraph/Home';
import { ImageResponse } from '~/utils/satori';

export const prerender = true;

export const GET: APIRoute = async (context) =>
	await ImageResponse(OGHome({ context }), {
		height: 630,
		width: 1200,
	});
