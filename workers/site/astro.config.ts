import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

import cloudflare from '@astrojs/cloudflare';
import { rehypeHeadingIds, unified } from '@astrojs/markdown-remark';
import preact from '@astrojs/preact';
import tailwind from '@tailwindcss/vite';
import { defineConfig, fontProviders, sharpImageService } from 'astro/config';
import { rehypeAccessibleEmojis } from 'rehype-accessible-emojis';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import rehypeExternalLinks from 'rehype-external-links';
import { rehypePrettyCode } from 'rehype-pretty-code';

import site from '#/site.config.ts';

// `document.astro` writes this script into each page as it is, so Astro cannot hash it.
const themeScript = readFileSync(new URL('./src/scripts/theme.js', import.meta.url));
const themeScriptHash = createHash('sha256').update(themeScript).digest('base64');

export default defineConfig({
	adapter: cloudflare({
		imageService: 'compile',
	}),
	build: {
		inlineStylesheets: 'always',
	},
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
				hashes: [`sha256-${themeScriptHash}`],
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
