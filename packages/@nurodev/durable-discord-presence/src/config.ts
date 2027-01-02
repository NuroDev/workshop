import type { DurableObjectCreatedExport, WorkerConfig } from 'cf/config';
import { bindings, exports as workerExports } from 'cf/config';

/**
 * The `env` of a `cloudflare.config.ts` that deploys this package as a Worker. It reads
 * both variables from secrets, so the config holds no values of its own.
 */
export const env = {
	DISCORD_BOT_TOKEN: bindings.secret(),
	DISCORD_USER_IDS: bindings.secret(),
} as const satisfies WorkerConfig['env'];

/**
 * The `exports` of a `cloudflare.config.ts` that deploys this package as a Worker.
 */
export const exports = {
	DurableDiscordPresence: workerExports.durableObject({
		storage: 'sqlite',
	}),
} as const satisfies Record<string, DurableObjectCreatedExport<undefined>>;
