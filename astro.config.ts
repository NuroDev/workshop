import cloudflare from '@astrojs/cloudflare';
import mdx from '@astrojs/mdx';
import preact from '@astrojs/preact';
import sitemap from '@astrojs/sitemap';
import tailwind from '@astrojs/tailwind';
import robotsTxt from 'astro-robots-txt';
import webmanifest from 'astro-webmanifest';
import { defineConfig } from 'astro/config';
import loadTailwindConfig from 'tailwindcss/loadConfig';

// biome-ignore lint/nursery/useImportRestrictions: <explanation>
import { rehypePlugins, remarkPlugins } from './src/utils/markdown';

// biome-ignore lint/nursery/useImportRestrictions: <explanation>
import { SITE_DESCRIPTION, SITE_TITLE, SITE_URL } from './src/constants';
function getSite(): string {
	if (import.meta.env.CF_PAGES_URL) return import.meta.env.CF_PAGES_URL;
	if (import.meta.env.SITE) return import.meta.env.SITE;
	if (import.meta.env.DEV) return 'http://localhost:4321';
	return SITE_URL;
}

const tailwindConfig = loadTailwindConfig(
	new URL('./tailwind.config.ts', import.meta.url).pathname,
);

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
		webmanifest({
			// @ts-expect-error The loaded Tailwind CSS config does not infer types
			background_color: tailwindConfig.theme?.extend?.colors.gray[950],
			config: {},
			description: SITE_DESCRIPTION,
			display: 'standalone',
			lang: 'en',
			name: `${SITE_TITLE} ─ engineer`,
			short_name: SITE_TITLE,
			start_url: '/',
			// @ts-expect-error The loaded Tailwind CSS config does not infer types
			theme_color: tailwindConfig.theme?.extend?.colors.primary[500],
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
		ssr: {
			external: ['@resvg/resvg-js'],
		},
		optimizeDeps: {
			exclude: ['@resvg/resvg-js'],
		},
	},
});
