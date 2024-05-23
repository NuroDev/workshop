import cloudflare from '@astrojs/cloudflare';
import mdx from '@astrojs/mdx';
import preact from '@astrojs/preact';
import sitemap from '@astrojs/sitemap';
import tailwind from '@astrojs/tailwind';
import robotsTxt from 'astro-robots-txt';
import { defineConfig } from 'astro/config';

import { rehypeAccessibleEmojis } from 'rehype-accessible-emojis';
import rehypeAutolinkHeadings from 'rehype-autolink-headings';
import rehypeExternalLinks from 'rehype-external-links';
import rehypePrettyCode from 'rehype-pretty-code';
import rehypeSlug from 'rehype-slug';

// biome-ignore lint/nursery/useImportRestrictions: <explanation>
import { SITE_URL } from './src/constants';

import type { Options as RehypeAutolinkHeadingsOptions } from 'rehype-autolink-headings';
import type { Options as RehypeExternalLinksOptions } from 'rehype-external-links';
import type { Options as RehypePrettyCodeOptions } from 'rehype-pretty-code';

function getSite(): string {
	if (import.meta.env.CF_PAGES_URL) return import.meta.env.CF_PAGES_URL;
	if (import.meta.env.SITE) return import.meta.env.SITE;
	if (import.meta.env.DEV) return 'http://localhost:4321';
	return SITE_URL;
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
	integrations: [
		mdx(),
		preact(),
		robotsTxt(),
		sitemap(),
		tailwind({
			applyBaseStyles: false,
		}),
	],
	markdown: {
		rehypePlugins: [
			rehypeSlug,
			[
				rehypeAutolinkHeadings,
				{
					behavior: 'prepend',
				} satisfies RehypeAutolinkHeadingsOptions,
			],
			[
				rehypePrettyCode,
				{
					theme: {
						dark: 'github-dark',
						light: 'github-light',
					},
				} satisfies RehypePrettyCodeOptions,
			],
			// @ts-expect-error The types for this plugin are old & out of date
			rehypeAccessibleEmojis,
			[
				rehypeExternalLinks,
				{
					target: '_blank',
					rel: ['noopener', 'noreferrer'],
				} satisfies RehypeExternalLinksOptions,
			],
		],
		// Note: We disable syntax highlighting here because we're using `rehype-pretty-code` instead
		syntaxHighlight: false,
	},
	output: 'hybrid',
	site: getSite(),
	vite: {
		ssr: {
			external: ['@resvg/resvg-js'],
		},
		optimizeDeps: {
			exclude: ['@resvg/resvg-js'],
		},
	},
});
