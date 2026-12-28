import { compatibilityDate } from '@nurodev/workspace/cloudflare';
import { bindings, defineConfig, exports } from 'cf/config';

import * as entrypoint from '#/index.ts' with { type: 'cf-worker' };

export default defineConfig((ctx) => ({
	worker: {
		compatibilityDate,
		entrypoint,
		env: {
			DISCORD_BOT_TOKEN: bindings.secret(),
			// One bot token holds one gateway session, so a preview leaves it to production.
			DISCORD_GATEWAY_ENABLED: bindings.text(ctx.isPreview ? 'false' : 'true'),
			DISCORD_USER_IDS: bindings.text(['84300695947218944'].join(', ')),
		},
		exports: {
			DurableDiscordPresence: exports.durableObject({
				storage: 'sqlite',
			}),
		},
		name: 'discord-presence',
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
		workersDev: false,
	},
}));
