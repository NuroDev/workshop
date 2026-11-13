import { GoogleFont, ImageResponse } from '@cf-wasm/og/node';
import type { APIRoute } from 'astro';

import { OGHome } from '#/components/OpenGraph/Home.tsx';

export const prerender = true;

export const GET: APIRoute = async () =>
	await ImageResponse.async(OGHome(), {
		fonts: [
			new GoogleFont('Inter', { weight: 400 }),
			new GoogleFont('Inter', { weight: 500 }),
			new GoogleFont('Inter', { weight: 700 }),
		],
		height: 630,
		width: 1200,
	});
