import { readFileSync } from 'node:fs';

import cloudflare from '@astrojs/cloudflare';
import mdx from '@astrojs/mdx';
import preact from '@astrojs/preact';
import sitemap from '@astrojs/sitemap';
import tailwind from '@astrojs/tailwind';
import global from 'astro-global';
import robots from 'astro-robots-txt';
import { defineConfig } from 'astro/config';
import JSON5 from 'json5';
import RehypeAutolinkHeadings from 'rehype-autolink-headings';

export function getSite(): string {
	if (import.meta.env.CF_PAGES_URL) return import.meta.env.CF_PAGES_URL;
	if (import.meta.env.SITE) return import.meta.env.SITE;
	return 'https://nuro.dev';
}

// https://astro.build/config
export default defineConfig({
	adapter: cloudflare({
		imageService: 'passthrough',
		wasmModuleImports: true,
	}),
	experimental: {
		contentCollectionJsonSchema: true,
	},
	integrations: [global(), mdx(), preact(), robots(), sitemap(), tailwind()],
	markdown: {
		shikiConfig: {
			// These themes are forked / downloaded from the official Tokyo night theme repository
			// https://github.com/enkia/tokyo-night-vscode-theme/tree/master/themes
			//
			// However, the themse use JSON5 / JSONC (JSON with comments) which is not supported by
			// by the standard JSON parser. So we use JSON5 to parse the json files.
			theme: JSON5.parse(
				readFileSync('./src/assets/shiki/tokyo-night-color-theme.json', 'utf-8'),
			),
		},
		rehypePlugins: [RehypeAutolinkHeadings],
		syntaxHighlight: 'shiki',
	},
	output: 'server',
	site: getSite(),
	vite: {
		ssr: {
			// Required for `/rss.xml` to work as we spawn a process
			// to extract the last modified date of the post from git
			external: ['node:async_hooks', 'node:child_process'],
		},
	},
});
