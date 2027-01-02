import * as entrypoint from '@nurodev/durable-discord-presence' with { type: 'cf-worker' };
import { exports } from '@nurodev/durable-discord-presence/config';
import { compatibilityDate } from '@nurodev/workspace/cloudflare';
import { bindings, defineConfig } from 'cf/config';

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
		exports,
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
