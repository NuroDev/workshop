#!/usr/bin/env node

import { pathToFileURL } from 'node:url';

import packageJson from '@nurodev/workspace/package.json' with { type: 'json' };
import { Result } from 'better-result';
import { cli, define } from 'gunshi';

import { clean } from '#/clean.ts';

const command = define({
	args: {
		dryRun: {
			default: false,
			description: 'Print the matched paths without deleting them',
			toKebab: true,
			type: 'boolean',
		},
		patterns: {
			description: `Glob patterns, such as '**/*.tsbuildinfo'`,
			multiple: true,
			required: true,
			type: 'positional',
		},
	},
	examples: `# Delete what each pattern matches in every pnpm workspace, or in the current package.
# Quote patterns so the shell does not expand them.
nuclean '{coverage,dist,node_modules}' '**/*.tsbuildinfo'
nuclean --dry-run '**/*.tsbuildinfo'`,
	name: 'nuclean',
	run: async ({ values: { dryRun, patterns } }) => {
		const result = await clean(pathToFileURL(`${process.cwd()}/`), patterns, {
			dryRun,
		});
		if (result.isErr()) {
			process.stderr.write(`${result.error.message}\n`);
			process.exitCode = 1;
			return;
		}

		if (dryRun)
			process.stdout.write(result.value.map((path) => `${path}\n`).join(''));
	},
});

const parsed = await Result.tryPromise({
	catch: (cause) => cause,
	try: async () =>
		cli(process.argv.slice(2), command, {
			name: 'nuclean',
			renderHeader: null,
			// Rendered below on stderr, because gunshi prints them on stdout.
			renderValidationErrors: null,
			strict: true,
			version: packageJson.version,
		}),
});

if (parsed.isErr()) {
	const errors =
		parsed.error instanceof AggregateError ? parsed.error.errors : [parsed.error];
	process.stderr.write(
		`${errors.map(String).join('\n')}\nRun \`nuclean --help\` for usage.\n`,
	);
	process.exitCode = 1;
}
