import { bindings, defineConfig, exports } from 'cf/config';

import * as entrypoint from './src/index' with { type: 'cf-worker' };

const WORKER_NAME = 'secretary';

export default defineConfig((ctx) => ({
	worker: {
		compatibilityDate: '2026-10-01',
		entrypoint,
		env: {
			CAREERS_STATE: bindings.kv({
				id: ctx.isPreview
					? '627904d2536d428f9a6c26122db92e0a'
					: '488bae29f0f4497fb343b3c3040019f0',
			}),
			CAREERS_WATCH: bindings.workflow({
				exportName: 'CareersWatchWorkflow',
				name: `${WORKER_NAME}-careers-watch`,
				worker: WORKER_NAME,
			}),
			DISCORD_BOT_TOKEN: bindings.secret(),
			DISCORD_CAREERS_CHANNEL_ID: bindings.text('1299680705860866149'),
			DISCORD_PUBLIC_KEY: bindings.text(
				'90efb64a1dee724eae12dcc32f9367555b9872be7905cbed672d49dbd8710c1a',
			),
		},
		exports: {
			CareersWatchWorkflow: exports.workflow({
				name: `${WORKER_NAME}-careers-watch`,
				schedules: ['0 9 * * *'], // Daily at 09:00 UTC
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
		// `workers.dev` route must stay enabled.
		// Discord posts button clicks to the `/interactions`
		// endpoint at `https://secretary.<subdomain>.workers.dev`.
		workersDev: true,
	},
}));
