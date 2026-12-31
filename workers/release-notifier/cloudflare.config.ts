import { compatibilityDate } from '@nurodev/workspace/cloudflare';
import { bindings, defineConfig, exports } from 'cf/config';

import * as entrypoint from '#/index.ts' with { type: 'cf-worker' };

const WORKER_NAME = 'release-notifier';

export default defineConfig(() => ({
	worker: {
		compatibilityDate,
		entrypoint,
		env: {
			DISCORD_WEBHOOK_URL: bindings.secret(),
			NPM_STAGE_TOKEN: bindings.secret(),
			// With no id, a production deploy creates the namespace and a preview gets no binding.
			RELEASES_STATE: bindings.kv(),
		},
		exports: {
			ReleaseNotifierWorkflow: exports.workflow({
				concurrency: {
					limit: 1,
				},
				name: WORKER_NAME,
				schedules: '*/5 * * * *',
			}),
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
