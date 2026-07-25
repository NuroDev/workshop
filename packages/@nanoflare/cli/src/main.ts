import { createMain, defineCommand } from 'citty';

import { dev } from './commands/dev';

/** Root `nanoflare` CLI command. */
export const main = defineCommand({
	meta: {
		description: 'A tiny, modular local dev runtime for Cloudflare Workers',
		name: 'nanoflare',
		version: '0.0.0',
	},
	subCommands: {
		dev,
	},
});

/** Runs the CLI against `process.argv`. */
export const run = createMain(main);
