import * as entrypoint from '@astrojs/cloudflare/entrypoints/server' with { type: 'cf-worker' };
import { defineConfig } from 'cf/config';

export default defineConfig({
	worker: {
		compatibilityDate: '2026-10-01',
		entrypoint,
		name: 'ios-app-landing',
		observability: {
			enabled: true,
			issues: {
				enabled: true,
			},
			logs: {
				enabled: true,
			},
		},
		previewUrls: true,
	},
});
