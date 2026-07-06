import fs from 'node:fs/promises';

import cloudflare from '@astrojs/cloudflare';
import { cacheCloudflare } from '@astrojs/cloudflare/cache';
import mdx from '@astrojs/mdx';
import preact from '@astrojs/preact';
import sitemap from '@astrojs/sitemap';
import tailwind from '@tailwindcss/vite';
import robotsTxt from 'astro-robots-txt';
import { defineConfig, fontProviders } from 'astro/config';
import { fileTypeFromBuffer } from 'file-type';
import type { Plugin } from 'vite';

import { rehypePlugins, remarkPlugins } from './src/utils/markdown.ts';

function base64(): Plugin {
	return {
		enforce: 'pre',
		load: async (id) => {
			const [path, query] = id.split('?');
			if (!path || query !== 'base64') return null;

			const buffer = await fs.readFile(path);
			const bufferBase64 = buffer.toString('base64');

			const mimeTypeResult = await fileTypeFromBuffer(buffer);
			const mimeType = mimeTypeResult?.mime ?? 'application/octet-stream';

			return `export default 'data:${mimeType};base64,${bufferBase64}';`;
		},
		name: 'base64',
	};
}

// https://astro.build/config
export default defineConfig({
	adapter: cloudflare({
		imageService: import.meta.env.PROD ? 'cloudflare-binding' : 'passthrough',
		prerenderEnvironment: 'node',
	}),
	cache: {
		provider: cacheCloudflare(),
	},
	devToolbar: {
		enabled: false,
	},
	fonts: [
		{
			cssVariable: '--font-inter',
			formats: ['woff', 'woff2'],
			name: 'Inter',
			provider: fontProviders.fontsource(),
			styles: ['normal', 'italic'],
			subsets: ['latin'],
			weights: [400, 500, 600, 700],
		},
	],
	integrations: [mdx(), preact(), robotsTxt(), sitemap()],
	markdown: {
		rehypePlugins,
		remarkPlugins,
		// Note: We disable syntax highlighting here because we're using `rehype-pretty-code` instead
		syntaxHighlight: false,
	},
	output: 'static',
	routeRules: {
		'/': { maxAge: 60, swr: 300 },
	},
	server: {
		allowedHosts: ['astro.dev.local'],
	},
	site: 'https://nuro.dev',
	vite: {
		css: {
			transformer: 'lightningcss',
		},
		plugins: [base64(), tailwind()],
	},
});
