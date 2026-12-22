import { defineConfig } from 'cf/config';

import * as entrypoint from '#/index.ts' with { type: 'cf-worker' };

export default defineConfig({
	worker: {
		compatibilityDate: '2026-10-01',
		entrypoint,
		name: 'syno-registry',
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
