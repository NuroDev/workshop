import { compatibilityDate } from '@nurodev/workspace/cloudflare';
import { bindings, defineConfig, exports } from 'cf/config';

import site from '#/site.config.ts';

export default defineConfig((ctx) => ({
	worker: {
		compatibilityDate,
		domains: ctx.isPreview ? [] : [new URL(site.url).hostname],
		env: {
			PRESENCE: bindings.worker({
				worker: 'discord-presence',
			}),
		},
		// TODO(@nurodev): Remove both after the first production deploy, which deletes their data.
		exports: {
			Dora: exports.durableObject({
				state: 'deleted',
			}),
			Universe: exports.durableObject({
				state: 'deleted',
			}),
		},
		name: 'site',
		observability: {
			issues: {
				enabled: true,
			},
			logs: {
				enabled: true,
			},
			traces: {
				enabled: true,
			},
		},
		previewUrls: true,
	},
}));
