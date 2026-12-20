import packageJson from '@nurodev/workspace/package.json' with { type: 'json' };
import { Result } from 'better-result';
import { cli, define } from 'gunshi';

import { cleanCommand } from '#/forge/commands/clean.ts';

const entryCommand = define({
	name: 'forge',
	run: () => {
		process.stderr.write('Missing a command.\nRun `forge --help` for usage.\n');
		process.exitCode = 1;
	},
});

/**
 * Runs the `forge` CLI with `argv`, the arguments after the program name. A failure
 * prints to stderr and sets `process.exitCode` to 1.
 */
export async function forge(argv: Array<string>): Promise<void> {
	const parsed = await Result.tryPromise({
		catch: (cause) => cause,
		try: async () =>
			cli(argv, entryCommand, {
				name: 'forge',
				renderHeader: null,
				// Rendered below on stderr, because gunshi prints them on stdout.
				renderValidationErrors: null,
				strict: true,
				subCommands: {
					clean: cleanCommand,
				},
				version: packageJson.version,
			}),
	});

	if (parsed.isOk()) return;

	const errors =
		parsed.error instanceof AggregateError ? parsed.error.errors : [parsed.error];
	process.stderr.write(
		`${errors.map(String).join('\n')}\nRun \`forge --help\` for usage.\n`,
	);
	process.exitCode = 1;
}
