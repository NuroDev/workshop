import { pathToFileURL } from 'node:url';

import { define } from 'gunshi';

import { clean } from '#/forge/clean.ts';

export const cleanCommand = define({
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
	description: 'Delete what each glob pattern matches, in every pnpm workspace',
	examples: `# Delete what each pattern matches in every pnpm workspace, or in the current package.
# Quote patterns so the shell does not expand them.
forge clean '{coverage,dist,node_modules}' '**/*.tsbuildinfo'
forge clean --dry-run '**/*.tsbuildinfo'`,
	name: 'clean',
	run: async ({ values: { dryRun, patterns } }) => {
		const result = await clean(pathToFileURL(`${process.cwd()}/`), patterns, {
			dryRun,
		});
		if (result.isErr()) {
			process.stderr.write(`${result.error.message}\n`);
			process.exitCode = 1;
			return;
		}

		if (dryRun) {
			process.stdout.write(result.value.map((path) => `${path}\n`).join(''));
		}
	},
});
