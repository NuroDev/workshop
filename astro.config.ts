import cloudflare from '@astrojs/cloudflare';
import mdx from '@astrojs/mdx';
import preact from '@astrojs/preact';
import sitemap from '@astrojs/sitemap';
import tailwind from '@tailwindcss/vite';
import icon from 'astro-icon';
import robotsTxt from 'astro-robots-txt';
import { defineConfig } from 'astro/config';
import { base64 } from 'vite-plugin-base64';

import { SITE_URL } from './src/constants.ts';
import { rehypePlugins, remarkPlugins } from './src/utils/markdown.ts';

function getSite(): string {
	if (process.env.CF_PAGES_URL && process.env.CF_PAGES_BRANCH !== 'main')
		return process.env.CF_PAGES_URL;
	if (import.meta.env.SITE) return import.meta.env.SITE;
	if (import.meta.env.DEV) return 'http://localhost:4321';
	return SITE_URL;
}

// https://astro.build/config
export default defineConfig({
	adapter: cloudflare({
		imageService: 'passthrough',
	}),
	build: {
		concurrency: 4,
	},
	integrations: [
		icon(),
		mdx(),
		preact(),
		robotsTxt({
			sitemap: new URL('/sitemap-index.xml', getSite()).href,
		}),
		sitemap(),
	],
	markdown: {
		rehypePlugins,
		remarkPlugins,
		// Note: We disable syntax highlighting here because we're using `rehype-pretty-code` instead
		syntaxHighlight: false,
	},
	output: 'static',
	server: {
		allowedHosts: ['astro.dev.local'],
	},
	site: getSite(),
	vite: {
		optimizeDeps: {
			exclude: ['@resvg/resvg-js'],
		},
		plugins: [base64(), tailwind()],
		ssr: {
			external: ['@resvg/resvg-js'],
		},
	},
});
