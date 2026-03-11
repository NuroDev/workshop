import type { APIRoute } from 'astro';
import { OGHome } from '~/components/OpenGraph/Home';
import { ImageResponse } from '~/utils/satori';

export const prerender = true;

export const GET: APIRoute = async (context) => {
	const { params } = context;

	const width = params.width ? Number.parseInt(params.width, 10) : 1200;
	const height = params.height ? Number.parseInt(params.height, 10) : 630;

	return await ImageResponse(context, OGHome({ context }), {
		height,
		width,
	});
};
