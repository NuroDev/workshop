import { parseConfig } from '@nanoflare/config';
import { Result } from 'better-result';
import { defineCommand } from 'citty';

import { startDevServer } from '../dev-server';
import { resolveEntry } from '../entry';

export const dev = defineCommand({
	args: {
		'compat-date': {
			description: 'Workers compatibility date (YYYY-MM-DD)',
			type: 'string',
		},
		'compat-flags': {
			description: 'Comma-separated Workers compatibility flags',
			type: 'string',
		},
		entry: {
			description: 'Path to the worker entry module (auto-detected when omitted)',
			required: false,
			type: 'positional',
		},
		host: {
			default: 'localhost',
			description: 'Host to listen on',
			type: 'string',
		},
		name: {
			default: 'worker',
			description: 'Worker name',
			type: 'string',
		},
		port: {
			default: '8787',
			description: 'Port to listen on (0 picks a free port)',
			type: 'string',
		},
	},
	meta: {
		description: 'Start a local dev server for a worker',
		name: 'dev',
	},
	async run({ args }) {
		const cwd = process.cwd();

		const entry = resolveEntry(cwd, args.entry);
		if (Result.isError(entry)) {
			console.error(entry.error.message);
			process.exitCode = 1;
			return;
		}

		const config = parseConfig({
			compatibilityDate: args['compat-date'],
			compatibilityFlags: args['compat-flags']
				?.split(',')
				.map((flag) => flag.trim())
				.filter((flag) => flag.length > 0),
			entry: entry.value,
			host: args.host,
			name: args.name,
			port: Number(args.port),
		});
		if (Result.isError(config)) {
			console.error(config.error.message);
			process.exitCode = 1;
			return;
		}

		const server = await startDevServer({ config: config.value, cwd });
		if (Result.isError(server)) {
			console.error(server.error.message);
			process.exitCode = 1;
			return;
		}

		const shutdown = (): void => {
			// Exit even if disposal fails, so Ctrl-C never leaves a process
			// holding the port.
			void server.value.dispose().then(
				() => process.exit(0),
				() => process.exit(1),
			);
		};
		process.once('SIGINT', shutdown);
		process.once('SIGTERM', shutdown);
	},
});
