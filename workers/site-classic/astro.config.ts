import cloudflare from '@astrojs/cloudflare';
import { rehypeHeadingIds, unified } from '@astrojs/markdown-remark';
import preact from '@astrojs/preact';
import site from '@nurodev/astro/site';
import tailwind from '@tailwindcss/vite';
import { defineConfig, fontProviders, sharpImageService } from 'astro/config';
import { rehypeAccessibleEmojis } from 'rehype-accessible-emojis';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import rehypeExternalLinks from 'rehype-external-links';
import { rehypePrettyCode } from 'rehype-pretty-code';

export default defineConfig({
	adapter: cloudflare({
		imageService: 'compile',
	}),
	build: {
		assets: '_design/classic',
		inlineStylesheets: 'always',
	},
	fonts: [
		{
			cssVariable: '--font-inter',
			name: 'Inter',
			options: {
				variants: [
					{
						src: ['./src/assets/fonts/inter-latin-400-normal.woff2'],
						style: 'normal',
						weight: 400,
					},
					{
						src: ['./src/assets/fonts/inter-latin-500-normal.woff2'],
						style: 'normal',
						weight: 500,
					},
					{
						src: ['./src/assets/fonts/inter-latin-600-normal.woff2'],
						style: 'normal',
						weight: 600,
					},
					{
						src: ['./src/assets/fonts/inter-latin-700-normal.woff2'],
						style: 'normal',
						weight: 700,
					},
					{
						src: ['./src/assets/fonts/inter-latin-400-italic.woff2'],
						style: 'italic',
						weight: 400,
					},
					{
						src: ['./src/assets/fonts/inter-latin-500-italic.woff2'],
						style: 'italic',
						weight: 500,
					},
					{
						src: ['./src/assets/fonts/inter-latin-600-italic.woff2'],
						style: 'italic',
						weight: 600,
					},
					{
						src: ['./src/assets/fonts/inter-latin-700-italic.woff2'],
						style: 'italic',
						weight: 700,
					},
				],
			},
			provider: fontProviders.local(),
		},
	],
	image: {
		service: sharpImageService({
			// Sharp counts the pixels of every frame, so a long GIF exceeds its default limit.
			limitInputPixels: false,
		}),
	},
	integrations: [preact()],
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
	security: {
		csp: {
			directives: [
				"default-src 'self'",
				"connect-src 'self' cloudflareinsights.com",
				"img-src 'self' i.scdn.co",
			],
			scriptDirective: {
				resources: ["'self'", 'static.cloudflareinsights.com'],
			},
			styleDirective: {
				resources: ["'self'", "'unsafe-inline'"],
			},
		},
	},
	// The default provisions a KV namespace, which nothing uses.
	session: false,
	site: site.url,
	vite: {
		optimizeDeps: {
			// Vite's scan misses both, because Astro and Preact add the imports while they transform
			// a file. Without them, the first page load on an empty cache bundles again and reloads.
			include: ['astro/virtual-modules/transitions-*.js', 'preact/devtools'],
		},
		plugins: [tailwind()],
	},
});
