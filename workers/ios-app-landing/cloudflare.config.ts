import { defineConfig } from 'cf/config';

export default defineConfig({
	worker: {
		compatibilityDate: '2026-10-01',
		entrypoint: '@astrojs/cloudflare/entrypoints/server',
		name: 'ios-app-landing',
		observability: {
			enabled: true,
		},
		previewUrls: true,
	},
});
