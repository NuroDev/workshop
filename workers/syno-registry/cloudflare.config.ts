import { defineConfig } from 'cf/config';

import * as entrypoint from './src/index' with { type: 'cf-worker' };

export default defineConfig(() => ({
	worker: {
		compatibilityDate: '2026-10-01',
		entrypoint,
		name: 'syno-registry',
		observability: {
			enabled: true,
			issues: {
				enabled: true,
			},
			logs: {
				enabled: true,
			},
		},
		// `workers.dev` route must stay enabled: the URL added to Package Center
		// as a package source is `https://syno-registry.<subdomain>.workers.dev`.
		workersDev: true,
	},
}));
