import { compatibilityDate } from '@nurodev/workspace/cloudflare';
import { bindings, defineConfig } from 'cf/config';

import * as entrypoint from '#/index.ts' with { type: 'cf-worker' };

export default defineConfig((ctx) => ({
	worker: {
		compatibilityDate,
		domains: ctx.isPreview ? [] : ['nuro.dev'],
		entrypoint,
		env: {
			DESIGN_CLASSIC: bindings.worker({
				worker: 'site-classic',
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
