import { bindings, defineConfig, exports } from 'cf/config';

const WORKER_NAME = 'valor';

export default defineConfig((_ctx) => ({
	worker: {
		compatibilityDate: '2026-09-01',
		entrypoint: 'src/index.ts',
		env: {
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
			logs: {
				enabled: true,
			},
		},
	},
}));
