import fs from 'node:fs/promises';

import cloudflare from '@astrojs/cloudflare';
import mdx from '@astrojs/mdx';
import preact from '@astrojs/preact';
import sitemap from '@astrojs/sitemap';
import tailwind from '@tailwindcss/vite';
import { defineConfig, envField } from 'astro/config';
import icon from 'astro-icon';
import robotsTxt from 'astro-robots-txt';
import { fileTypeFromBuffer } from 'file-type';
import type { Plugin } from 'vite';

import { rehypePlugins, remarkPlugins } from './src/utils/markdown.ts';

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
	env: {
		schema: {
			DISCORD_USER_ID: envField.string({
				access: 'public',
				context: 'client',
			}),
		},
	},
	integrations: [
		icon(),
		mdx(),
		preact(),
		robotsTxt({
			sitemap: new URL('/sitemap-index.xml', import.meta.url).href,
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
	site: 'https://nuro.dev',
	vite: {
		plugins: [base64(), tailwind()],
	},
});
