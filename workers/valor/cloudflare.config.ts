import { compatibilityDate } from '@nurodev/workspace/cloudflare';
import { bindings, defineConfig, exports } from 'cf/config';

import * as entrypoint from '#/index.ts' with { type: 'cf-worker' };

const WORKER_NAME = 'valor';

export default defineConfig(() => ({
	worker: {
		compatibilityDate,
		entrypoint,
		env: {
			DISCORD_BOT_TOKEN: bindings.secret(),
			DISCORD_CHANNEL_ID: bindings.secret(),
			VALOR: bindings.workflow({
				exportName: 'ValorWorkflow',
				name: WORKER_NAME,
				worker: WORKER_NAME,
			}),
		},
		exports: {
			ValorWorkflow: exports.workflow({
				name: WORKER_NAME,
				schedules: '0 * * * *',
			}),
		},
		limits: {
			// A run polls a match for hours, and one invocation can serve many of its polls.
			cpuMs: 300_000,
		},
		name: WORKER_NAME,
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
		previewUrls: false,
		workersDev: false,
	},
}));
