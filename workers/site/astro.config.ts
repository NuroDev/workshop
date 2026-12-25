import cloudflare from '@astrojs/cloudflare';
import tailwind from '@tailwindcss/vite';
import { defineConfig, fontProviders } from 'astro/config';

import { SITE_URL } from '#/constants.ts';

export default defineConfig({
	adapter: cloudflare({
		// The default provisions a Cloudflare Images binding, which nothing uses.
		imageService: 'passthrough',
	}),
	fonts: [
		{
			cssVariable: '--font-inter',
			formats: ['woff2'],
			name: 'Inter',
			provider: fontProviders.fontsource(),
			styles: ['normal', 'italic'],
			subsets: ['latin'],
			weights: [400, 500, 600, 700],
		},
	],
	// A static build has no Worker, only assets.
	output: 'server',
	// The default provisions a KV namespace, which nothing uses.
	session: false,
	site: SITE_URL,
	vite: {
		plugins: [tailwind()],
	},
});
