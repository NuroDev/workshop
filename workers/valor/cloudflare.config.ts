import { bindings, defineConfig, exports } from 'cf/config';

import * as entrypoint from './src/index' with { type: 'cf-worker' };

const WORKER_NAME = 'valor';

export default defineConfig((_ctx) => ({
	worker: {
		compatibilityDate: '2026-10-01',
		entrypoint,
		env: {
			DISCORD_BOT_TOKEN: bindings.secret(),
			DISCORD_CHANNEL_ID: bindings.secret(),
			MATCH_DISCOVERY: bindings.workflow({
				exportName: 'MatchDiscoveryWorkflow',
				name: `${WORKER_NAME}-match-discovery`,
				worker: WORKER_NAME,
			}),
			MATCH_TRACKER: bindings.workflow({
				exportName: 'MatchTrackerWorkflow',
				name: `${WORKER_NAME}-match-tracker`,
				worker: WORKER_NAME,
			}),
		},
		exports: {
			MatchDiscoveryWorkflow: exports.workflow({
				name: `${WORKER_NAME}-match-discovery`,
				schedules: ['0 * * * *'], // Every hour
			}),
			MatchTrackerWorkflow: exports.workflow({
				limits: {
					steps: 25_000,
				},
				name: `${WORKER_NAME}-match-tracker`,
			}),
		},
		// Long-lived trackers poll for hours; the 30s default CPU
		// budget per invocation is too small for a full tracker life.
		limits: {
			cpuMs: 300_000,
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
		// No public URLs: valor runs only on its cron and Workflows,
		// and its `fetch` handler returns 404.
		previewUrls: false,
		workersDev: false,
	},
}));
