import { compatibilityDate } from '@nurodev/workspace/cloudflare';
import { bindings, defineConfig, triggers } from 'cf/config';

import * as entrypoint from '#/index.ts' with { type: 'cf-worker' };

const WORKER_NAME = 'vp-remote-cache';

export default defineConfig((ctx) => ({
	worker: {
		compatibilityDate,
		// `enable_request_signal` aborts `request.signal` when the client disconnects, which ends the deadline of the request.
		compatibilityFlags: ['enable_request_signal', 'nodejs_compat'],
		entrypoint,
		env: {
			ARTIFACTS: bindings.r2({
				name: ctx.isPreview ? `${WORKER_NAME}-preview` : WORKER_NAME,
			}),
			CACHE_TOKEN: bindings.secret(),
			INDEX: bindings.d1({
				name: ctx.isPreview ? `${WORKER_NAME}-preview` : WORKER_NAME,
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
		// Cloudflare runs no schedule for a Preview.
		triggers: ctx.isPreview
			? []
			: [
					triggers.scheduled({
						schedule: '*/5 * * * *',
					}),
				],
		workersDev: true,
	},
}));
