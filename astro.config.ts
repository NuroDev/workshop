import { readFile } from 'node:fs/promises';

import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import compress from '@playform/compress';
import global from 'astro-global';
import JSON5 from 'json5';
import mdx from '@astrojs/mdx';
import preact from '@astrojs/preact';
import RehypeAutolinkHeadings from 'rehype-autolink-headings';
import robots from 'astro-robots-txt';
import sitemap from '@astrojs/sitemap';
import tailwind from '@astrojs/tailwind';

import { getSite } from './src/utils/site';

// These themes are forked / downloaded from the official Tokyo night theme repository
// https://github.com/enkia/tokyo-night-vscode-theme/tree/master/themes
//
// However, the themse use JSON5 / JSONC (JSON with comments) which is not supported by
// by the standard JSON parser. So we use JSON5 to parse the json files.
const [
	shikiDarkTheme,
	// shikiLightTheme,
] = await Promise.all([
	readFile('./public/shiki/tokyo-night-color-theme.json', 'utf-8').then(JSON5.parse),
	readFile('./public/shiki/tokyo-night-light-color-theme.json', 'utf-8').then(JSON5.parse),
]);

// https://astro.build/config
export default defineConfig({
	adapter: cloudflare({
		imageService: 'passthrough',
		wasmModuleImports: true,
	}),
	integrations: [
		global(),
		mdx(),
		preact(),
		robots(),
		sitemap(),
		tailwind(),

		// Make sure this runs last to compress stuff after all other integrations
		compress(),
	],
	markdown: {
		shikiConfig: {
			theme: shikiDarkTheme,
			// Temporarily disable until I add proper theme support
			// experimentalThemes: {
			// 	light: shikiLightTheme,
			// 	dark: shikiDarkTheme,
			// },
		},
		rehypePlugins: [RehypeAutolinkHeadings],
		remarkPlugins: [],
		syntaxHighlight: 'shiki',
	},
	output: 'server',
	site: getSite(),
});
