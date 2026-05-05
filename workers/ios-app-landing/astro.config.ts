import cloudflare from '@astrojs/cloudflare';
import tailwind from '@tailwindcss/vite';
import { defineConfig, fontProviders } from 'astro/config';

// https://astro.build/config
export default defineConfig({
	adapter: cloudflare({
		imageService: import.meta.env.PROD ? 'cloudflare-binding' : 'passthrough',
		prerenderEnvironment: 'node',
	}),
	devToolbar: {
		enabled: false,
	},
	experimental: {
		rustCompiler: true,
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
		{
			cssVariable: '--font-newsreader',
			formats: ['woff', 'woff2'],
			name: 'Newsreader',
			provider: fontProviders.fontsource(),
			styles: ['normal', 'italic'],
			subsets: ['latin'],
			weights: [400, 500, 600, 700],
		},
	],
	output: 'static',
	vite: {
		css: {
			transformer: 'lightningcss',
		},
		plugins: [tailwind()],
	},
});
