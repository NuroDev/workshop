import { defineConfig } from 'astro/config';

import tailwind from '@astrojs/tailwind';

function getSite(): string {
	if (import.meta.env.CF_PAGES_URL) return import.meta.env.CF_PAGES_URL;
	if (import.meta.env.SITE) return import.meta.env.SITE;
	return 'https://nuro.dev';
}

// https://astro.build/config
export default defineConfig({
	experimental: {
		contentCollectionJsonSchema: true,
	},
	integrations: [tailwind()],
	site: getSite(),
});
