import cloudflare from '@astrojs/cloudflare';
import mdx from '@astrojs/mdx';
import preact from '@astrojs/preact';
import sitemap from '@astrojs/sitemap';
import tailwind from '@astrojs/tailwind';
import robotsTxt from 'astro-robots-txt';
import { defineConfig } from 'astro/config';
import rehypeAutolinkHeadings, {
	type Options as RehypeAutolinkHeadingsOptions,
} from 'rehype-autolink-headings';
import rehypeSlug from 'rehype-slug';

function getSite(): string {
	if (import.meta.env.CF_PAGES_URL) return import.meta.env.CF_PAGES_URL;
	if (import.meta.env.SITE) return import.meta.env.SITE;
	if (import.meta.env.DEV) return 'http://localhost:4321';
	return 'https://nuro.dev';
}

// https://astro.build/config
export default defineConfig({
	adapter: cloudflare({
		imageService: 'compile',
	}),
	experimental: {
		contentCollectionJsonSchema: true,
	},
	integrations: [mdx(), preact(), robotsTxt(), sitemap(), tailwind()],
	markdown: {
		shikiConfig: {
			themes: {
				dark: 'github-dark',
				light: 'github-light',
			},
		},
		rehypePlugins: [
			rehypeSlug,
			[
				rehypeAutolinkHeadings,
				{
					behavior: 'prepend',
				} satisfies RehypeAutolinkHeadingsOptions,
			],
		],
		syntaxHighlight: 'shiki',
	},
	output: 'hybrid',
	site: getSite(),
});
