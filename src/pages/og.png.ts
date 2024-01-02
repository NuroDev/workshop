import { ImageResponse } from '@vercel/og';

import { DefaultOG } from '~/components/og/Default';

export const prerender = true;

export async function GET() {
	return new ImageResponse(DefaultOG({}), {
		height: 600,
		width: 1200,
	});
}
