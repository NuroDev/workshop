import fs from 'node:fs/promises';

import cloudflare from '@astrojs/cloudflare';
import mdx from '@astrojs/mdx';
import preact from '@astrojs/preact';
import sitemap from '@astrojs/sitemap';
import tailwind from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import icon from 'astro-icon';
import robotsTxt from 'astro-robots-txt';
import { fileTypeFromBuffer } from 'file-type';
import type { Plugin } from 'vite';

import { SITE_URL } from './src/constants.ts';
import { rehypePlugins, remarkPlugins } from './src/utils/markdown.ts';

function getSite(): string {
	if (process.env.CF_PAGES_URL && process.env.CF_PAGES_BRANCH !== 'main')
		return process.env.CF_PAGES_URL;
	if (import.meta.env.SITE) return import.meta.env.SITE;
	if (import.meta.env.DEV) return 'http://localhost:4321';
	return SITE_URL;
}

function base64(): Plugin {
	return {
		name: 'base64',
		enforce: 'pre',
		load: async (id) => {
			const [path, query] = id.split('?');
			if (!path || query !== 'base64') return null;

			const buffer = await fs.readFile(path);
			const base64 = buffer.toString('base64');

			const mimeTypeResult = await fileTypeFromBuffer(
				// @ts-expect-error `Buffer` types mismatch
				buffer,
			);
			const mimeType = mimeTypeResult?.mime ?? 'application/octet-stream';

			return `export default 'data:${mimeType};base64,${base64}';`;
		},
	};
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
		plugins: [base64(), tailwind()],
	},
});
