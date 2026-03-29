import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

import { Resvg } from '@resvg/resvg-js';
import { fontData } from 'astro:assets';
import type { JSX } from 'preact/jsx-runtime';
import type { FontStyle, FontWeight, SatoriOptions } from 'satori';
import satori from 'satori';

type FontOptions = SatoriOptions['fonts'][number];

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
	fonts?: Array<FontOptions>;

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

async function loadAstroFontsToSatori(): Promise<Array<FontOptions>> {
	const distClientDir = join(process.cwd(), 'dist', 'client');

	return await Promise.all(
		Object.entries(fontData)
			.map(([fontVarName, fonts]) => {
				const lowercaseFontName = fontVarName
					.split('--font-')
					.filter(Boolean)[0] as string;
				const fontName =
					lowercaseFontName.charAt(0).toUpperCase() +
					lowercaseFontName.slice(1);

				return fonts.map(async ({ src, style, weight }) => {
					const parsedWeight = weight ? Number.parseInt(weight) : undefined;

					const woffSrc = src.find((s) => s.format === 'woff');
					if (!woffSrc)
						throw new Error(
							`No \`woff\` formatted font found \`${fontVarName}\`. Make sure to add it to your Astro font's required \`formats\` array.`,
						);

					// TODO(@nurodev): Switch to using `getFontBuffer` when it's re-added
					const relativePath = woffSrc.url.startsWith('/')
						? woffSrc.url.slice(1)
						: woffSrc.url;
					const filePath = join(distClientDir, relativePath);
					const data = await readFile(filePath);

					return {
						data: data.buffer,
						name: fontName,
						style: style as FontStyle,
						weight: parsedWeight as FontWeight,
					};
				});
			})
			.flat(),
	);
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
 * export const GET = async () => {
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
): Promise<Response> {
	const { fonts, height = 630, width = 1200, ...rest } = options;

	const svg = await satori(element, {
		fonts: fonts ?? (await loadAstroFontsToSatori()),
		height,
		width,
		...rest,
	});

	const image = new Resvg(svg, {
		fitTo: {
			mode: 'width',
			value: width,
		},
	})
		.render()
		.asPng() as unknown as ArrayBuffer;

	const cacheControl = import.meta.env.DEV
		? 'no-cache, no-store'
		: ['public', 'immutable', 'no-transform', 'max-age=31536000'].join(', ');

	return new Response(image, {
		headers: {
			'Cache-Control': cacheControl,
			'Content-Type': 'image/png',
		},
	});
}
