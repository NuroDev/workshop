import { compatibilityDate } from '@nurodev/workspace/cloudflare';
import { bindings, defineConfig, triggers } from 'cf/config';

import * as entrypoint from '#/index.ts' with { type: 'cf-worker' };

export default defineConfig((ctx) => ({
	worker: {
		compatibilityDate,
		entrypoint,
		env: {
			BUILDS_API_TOKEN: bindings.secret(),
			DISCORD_WEBHOOK_URL: bindings.secret(),
			PRODUCTION_BRANCH: bindings.text('main'),
		},
		name: 'build-notifier',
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
		// A Preview cannot consume a queue.
		triggers: ctx.isPreview
			? []
			: [
					triggers.queue({
						maxRetries: 8,
						name: 'build-events',
						retryDelay: 30,
					}),
				],
		workersDev: false,
	},
}));
