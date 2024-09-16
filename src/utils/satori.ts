import { Resvg } from '@resvg/resvg-js';
import satori from 'satori';

import type { ResvgRenderOptions } from '@resvg/resvg-js';
import type { JSX } from 'preact/jsx-runtime';
import type { SatoriOptions } from 'satori';

// TODO(@nurodev): Replace with local Inter font url
const DEFAULT_FONT_DOWNLOAD_URL =
	// biome-ignore lint/nursery/noSecrets: Biome thinks an external font is a secret
	'https://og-playground.vercel.app/inter-latin-ext-700-normal.woff';

interface ImageResponseOptions {
	/**
	 * Display debug information on the image.
	 *
	 * @default false
	 */
	debug?: boolean;

	/**
	 * A list of fonts to use.
	 *
	 * @default Noto Sans Latin Regular.
	 */
	fonts?: SatoriOptions['fonts'];

	/**
	 * The height of the image.
	 *
	 * @default 630
	 */
	height?: number;

	/**
	 * The width of the image.
	 *
	 * @default 1200
	 */
	width?: number;
}

/**
 * Convert a provided JSX component to a PNG image using Satori.
 *
 * This function is a re-implementation of the `@vercel/og` library
 * with a number of modifications to make it work with Astro + Cloudflare.
 *
 * @see https://www.npmjs.com/package/@vercel/og
 * @see https://github.com/florian-lefebvre/satori-astro/tree/main
 * @see https://www.kozhuhds.com/blog/generating-static-open-graph-og-images-in-astro-using-vercel-og/
 * @see https://www.knaap.dev/posts/dynamic-og-images-with-any-static-site-generator/
 * @see https://blog.otterlord.dev/posts/dynamic-opengraph/
 *
 * @param element - The JSX element to render.
 * @param options - The options to use when rendering the image.
 *
 * @example
 * ```ts
 * export const GET = async (context) => {
 * 	return await ImageResponse(<div><h1>Hello World</h1></div>, {
 * 		height: 630,
 * 		width: 1200,
 * 	})
 * };
 * ```
 *
 * @returns A `Response` containing the rendered image.
 */
export async function ImageResponse(
	element: JSX.Element,
	options: ImageResponseOptions = {},
) {
	const {
		fonts = [
			{
				name: 'Inter',
				data: await fetch(DEFAULT_FONT_DOWNLOAD_URL).then((res) =>
					res.arrayBuffer(),
				),
				style: 'normal',
			},
		],
		height = 630,
		width = 1200,
		...rest
	} = options;

	const svg = await satori(element, {
		fonts,
		height,
		width,
		...rest,
	});

	const resvgOptions = {
		fitTo: {
			mode: 'width',
			value: width,
		},
	} satisfies ResvgRenderOptions;
	const image = new Resvg(svg, resvgOptions).render().asPng();

	return new Response(image, {
		headers: {
			'Content-Type': 'image/png',
			'Cache-Control': import.meta.env.DEV
				? 'no-cache, no-store'
				: ['public', 'immutable', 'no-transform', 'max-age=31536000'].join(', '),
		},
	});
}
