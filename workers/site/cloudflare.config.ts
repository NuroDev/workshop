import { bindings, defineConfig, exports } from 'cf/config';

import * as entrypoint from './src/worker' with { type: 'cf-worker' };

const WORKER_NAME = 'site';

export default defineConfig((ctx) => ({
	worker: {
		compatibilityDate: '2026-10-01',
		domains: ctx.isPreview ? [] : ['nuro.dev'],
		entrypoint,
		env: {
			COLLECTIONS: bindings.d1({
				id: '00000000-0000-0000-0000-000000000000',
				name: 'site-collections',
			}),
			DISCORD_USER_ID: bindings.text('84300695947218944'),
			DORA: bindings.durableObject({
				exportName: 'Dora',
				worker: WORKER_NAME,
			}),
			DORA_DISCORD_BOT_TOKEN: bindings.secret(),
			ENVIRONMENT: bindings.text(
				ctx.isPreview ? 'preview' : (ctx.mode ?? 'production'),
			),
			UNIVERSE: bindings.durableObject({
				exportName: 'Universe',
				worker: WORKER_NAME,
			}),
		},
		exports: {
			Dora: exports.durableObject({
				storage: 'sqlite',
			}),
			Universe: exports.durableObject({
				storage: 'sqlite',
			}),
		},
		name: WORKER_NAME,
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
}));
