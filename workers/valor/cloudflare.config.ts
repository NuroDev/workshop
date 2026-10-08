import { bindings, defineConfig, exports } from 'cf/config';

import * as entrypoint from './src/index' with { type: 'cf-worker' };

const WORKER_NAME = 'valor';

export default defineConfig((_ctx) => ({
	worker: {
		compatibilityDate: '2026-10-01',
		entrypoint,
		env: {
			DISCORD_BOT_TOKEN: bindings.secret(),
			DISCORD_WEBHOOK_URL: bindings.secret(),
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
	},
}));
