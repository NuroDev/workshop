import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import { d1, r2 } from '@emdash-cms/cloudflare';
import icon from 'astro-iconset';
import { defineConfig, fontProviders } from 'astro/config';
import emdash from 'emdash/astro';

export default defineConfig({
	adapter: cloudflare(),
	devToolbar: {
		enabled: false,
	},
	fonts: [
		{
			cssVariable: '--font-sans',
			fallbacks: ['sans-serif'],
			name: 'Archivo',
			provider: fontProviders.google(),
			weights: [400, 500, 600, 700, 800, 900],
		},
	],
	image: {
		layout: 'constrained',
		responsiveStyles: true,
	},
	integrations: [
		react(),
		icon({
			// Only ship the Phosphor icons actually referenced in templates,
			// not the full @iconify-json/ph set (which adds megabytes to the
			// deployed worker bundle).
			include: {
				ph: ['check', 'map-pin', 'phone'],
			},
		}),
		emdash({
			database: d1({
				binding: 'DB',
				session: 'auto',
			}),
			plugins: [
				{
					// Absolute file:// URL so the virtual emdash/plugins module
					// can resolve this at build time (relative paths fail because
					// the virtual module has no on-disk location to anchor them).
					entrypoint: new URL('./src/plugins/ezpz/index.ts', import.meta.url)
						.href,
					id: 'ezpz',
					version: '0.1.0',
				},
			],
			storage: r2({
				binding: 'MEDIA',
			}),
		}),
	],
	output: 'server',
	vite: {
		ssr: {
			optimizeDeps: {
				// Pre-bundle so it isn't discovered mid-render, which would trigger
				// a Vite dep re-optimization and break in-flight worker imports
				// under the Cloudflare dev runner (workerd).
				include: ['astro-iconset/components'],
			},
		},
	},
});
