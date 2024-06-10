import cloudflare from '@astrojs/cloudflare';
import mdx from '@astrojs/mdx';
import preact from '@astrojs/preact';
import sitemap from '@astrojs/sitemap';
import tailwind from '@astrojs/tailwind';
import robotsTxt from 'astro-robots-txt';
import { defineConfig } from 'astro/config';
import { base64 } from 'vite-plugin-base64';

// biome-ignore lint/nursery/useImportRestrictions: <explanation>
import { rehypePlugins, remarkPlugins } from './src/utils/markdown.ts';

// biome-ignore lint/nursery/useImportRestrictions: <explanation>
import { SITE_URL } from './src/constants.ts';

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
		wasmModuleImports: true,
	}),
	experimental: {
		contentCollectionJsonSchema: true,
	},
	integrations: [
		mdx(),
		preact(),
		robotsTxt({
			sitemap: new URL('/sitemap-index.xml', getSite()).href,
		}),
		sitemap(),
		tailwind({
			applyBaseStyles: false,
		}),
	],
	markdown: {
		rehypePlugins,
		remarkPlugins,
		// Note: We disable syntax highlighting here because we're using `rehype-pretty-code` instead
		syntaxHighlight: false,
	},
	output: 'hybrid',
	site: getSite(),
	vite: {
		plugins: [base64()],
		ssr: {
			external: ['@resvg/resvg-js'],
		},
		optimizeDeps: {
			exclude: ['@resvg/resvg-js'],
		},
	},
});
