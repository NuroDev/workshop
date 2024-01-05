import { ImageResponse } from '@vercel/og';

import { DefaultOG } from '~/components/og/Default';

import type { APIRoute } from 'astro';

export const prerender = true;

export const GET: APIRoute = () =>
	new ImageResponse(DefaultOG({}), {
		height: 600,
		width: 1200,
	});
