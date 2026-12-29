import { compatibilityDate } from '@nurodev/workspace/cloudflare';
import { defineConfig } from 'cf/config';

import * as entrypoint from '#/index.ts' with { type: 'cf-worker' };

export default defineConfig({
	worker: {
		compatibilityDate,
		entrypoint,
		name: 'synology-registry',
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
		workersDev: true,
	},
});
