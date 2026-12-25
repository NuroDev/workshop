import cloudflare from '@astrojs/cloudflare';
import { rehypeHeadingIds, unified } from '@astrojs/markdown-remark';
import tailwind from '@tailwindcss/vite';
import { defineConfig, fontProviders, sharpImageService } from 'astro/config';
import { rehypeAccessibleEmojis } from 'rehype-accessible-emojis';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import rehypeExternalLinks from 'rehype-external-links';
import { rehypePrettyCode } from 'rehype-pretty-code';

import { SITE_URL } from '#/constants.ts';

export default defineConfig({
	adapter: cloudflare({
		imageService: 'compile',
	}),
	fonts: [
		{
			cssVariable: '--font-inter',
			formats: ['woff2'],
			name: 'Inter',
			provider: fontProviders.fontsource(),
			styles: ['normal', 'italic'],
			subsets: ['latin'],
			weights: [400, 500, 600, 700],
		},
	],
	image: {
		service: sharpImageService({
			// Sharp counts the pixels of every frame, so a long GIF exceeds its default limit.
			limitInputPixels: false,
		}),
	},
	markdown: {
		processor: unified({
			rehypePlugins: [
				rehypeHeadingIds,
				[
					rehypeAutolinkHeadings,
					{
						behavior: 'prepend',
					},
				],
				[
					rehypePrettyCode,
					{
						theme: {
							dark: 'github-dark',
							light: 'github-light',
						},
					},
				],
				() => (tree) => {
					rehypeAccessibleEmojis()(tree);
				},
				[
					rehypeExternalLinks,
					{
						rel: ['noopener', 'noreferrer'],
						target: '_blank',
					},
				],
			],
		}),
		syntaxHighlight: false,
	},
	// A static build has no Worker, only assets.
	output: 'server',
	// The default provisions a KV namespace, which nothing uses.
	session: false,
	site: SITE_URL,
	vite: {
		plugins: [tailwind()],
	},
});
