import { compatibilityDate } from '@nurodev/workspace/cloudflare';
import { bindings, defineConfig, exports } from 'cf/config';

import * as entrypoint from '#/index.ts' with { type: 'cf-worker' };

const WORKER_NAME = 'cf-careers-forwarder';

export default defineConfig((ctx) => ({
	worker: {
		compatibilityDate,
		entrypoint,
		env: {
			CAREERS_STATE: bindings.kv({
				id: ctx.isPreview
					? '5c3e20598d0c443e80b5525abfb6a489'
					: 'ec2b805821954b09b72fdab5fd7aa93f',
			}),
			DISCORD_BOT_TOKEN: bindings.secret(),
			DISCORD_CAREERS_CHANNEL_ID: bindings.text('1299680705860866149'),
			DISCORD_PUBLIC_KEY: bindings.text(
				'90efb64a1dee724eae12dcc32f9367555b9872be7905cbed672d49dbd8710c1a',
			),
		},
		exports: {
			CareersForwarderWorkflow: exports.workflow({
				concurrency: {
					limit: 1,
				},
				name: WORKER_NAME,
				schedules: '0 9 * * *',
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
		workersDev: true,
	},
}));
