import { ImageResponse } from '@vercel/og';

import { Homepage } from '~/components/OpenGraph/Homepage';

import type { APIRoute } from 'astro';

export const prerender = true;

export const GET: APIRoute = (context) => {
	const { params } = context;

	const width = params.width ? Number.parseInt(params.width) : 1200;
	const height = params.height ? Number.parseInt(params.height) : 630;

	return new ImageResponse(Homepage({ context }), {
		height,
		width,
	});
};
