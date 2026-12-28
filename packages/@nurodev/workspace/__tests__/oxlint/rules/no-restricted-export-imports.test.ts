import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

import type { Options } from 'vite-plus/lint/plugins';

import { noRestrictedExportImports } from '#/oxlint/rules/no-restricted-export-imports.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

const OPTIONS = [
	{
		restrictions: [
			{
				export: './client',
				message: 'Validate by hand.',
				pattern: '^zod(/|$)',
			},
		],
	},
] satisfies Options;

const FILES = {
	'aliases/config.ts': dedent /* typescript */ `
		export const config = {};
	`,
	'aliases/package.json': dedent /* json */ `
		{
			"imports": {
				"#/*": "./src/*",
				"#/config.ts": "./config.ts",
				"#/utils/*": "./src/helpers/*"
			},
			"exports": {
				"./client": "./src/client.ts"
			}
		}
	`,
	'aliases/src/client.ts': dedent /* typescript */ `
		import { existsSync } from 'node:fs';

		import type { Schema } from '#/schema.ts';
		import { DEFAULT_PATH } from '#/utils/parse.ts';

		export { config } from '#/format.ts';

		export const schema: Schema = existsSync(DEFAULT_PATH) ? 'file' : 'none';
	`,
	'aliases/src/format.ts': dedent /* typescript */ `
		export { config } from '#/config.ts';

		export const lazy = import('#/lazy.ts');
	`,
	'aliases/src/helpers/parse.ts': dedent /* typescript */ `
		export const DEFAULT_PATH = 'data.json';
	`,
	'aliases/src/lazy.ts': dedent /* typescript */ `
		export const client = import('#/client.ts');
	`,
	'aliases/src/schema.ts': dedent /* typescript */ `
		export type Schema = 'file' | 'none';
	`,
	'conditions/package.json': dedent /* json */ `
		{
			"exports": {
				"./client": {
					"types": "./dist/client.d.ts",
					"worker": null,
					"default": "./src/client.ts"
				}
			}
		}
	`,
	'conditions/src/client.ts': dedent /* typescript */ `
		export const client = true;
	`,
	'no-client/package.json': dedent /* json */ `
		{
			"exports": {
				".": "./src/index.ts"
			}
		}
	`,
	'no-client/src/index.ts': dedent /* typescript */ `
		export const index = true;
	`,
};

// The packages live outside the repository, where knip, the coverage report, and the repository tests would count their files.
const PACKAGES = pathToFileURL(
	`${mkdtempSync(`${tmpdir()}/restricted-export-imports-`)}/`,
);
for (const [path, content] of Object.entries(FILES)) {
	const file = new URL(path, PACKAGES);
	mkdirSync(new URL('.', file), {
		recursive: true,
	});
	writeFileSync(file, content);
}

function getPath(path: string): string {
	return fileURLToPath(new URL(path, PACKAGES));
}

function getError(
	specifier: string,
	chain: string,
): { data: Record<string, string>; messageId: string } {
	return {
		data: {
			chain,
			export: './client',
			message: 'Validate by hand.',
			specifier,
		},
		messageId: 'noRestrictedExportImports',
	};
}

ruleTester.run('no-restricted-export-imports', noRestrictedExportImports, {
	invalid: [
		{
			code: dedent /* typescript */ `
				import { z } from 'zod';
				import * as mini from 'zod/mini';
				import {} from 'zod/v3';
				import 'zod/v4';
				export { core, type Core } from 'zod/v4/core';
				export * from 'zod/locales';
			`,
			errors: [
				{
					...getError('zod', 'src/client.ts'),
					column: 18,
					endColumn: 23,
					line: 1,
				},
				getError('zod/mini', 'src/client.ts'),
				getError('zod/v3', 'src/client.ts'),
				getError('zod/v4', 'src/client.ts'),
				getError('zod/v4/core', 'src/client.ts'),
				getError('zod/locales', 'src/client.ts'),
			],
			filename: getPath('aliases/src/client.ts'),
			name: 'each form of import and re-export, in the entry itself',
			options: OPTIONS,
		},
		{
			code: dedent /* typescript */ `
				import { z } from 'zod';
			`,
			errors: [getError('zod', 'src/client.ts > src/helpers/parse.ts')],
			filename: getPath('aliases/src/helpers/parse.ts'),
			name: 'a file behind the most specific alias pattern',
			options: OPTIONS,
		},
		{
			code: dedent /* typescript */ `
				export const load = async () => import('zod/v3');
				export const loadLocale = async (name) => import(\`zod/locales/\${name}\`);
			`,
			errors: [
				getError('zod/v3', 'src/client.ts > src/format.ts'),
				getError('zod/locales/${name}', 'src/client.ts > src/format.ts'),
			],
			filename: getPath('aliases/src/format.ts'),
			name: 'a dynamic import, in a file that the client re-exports',
			options: OPTIONS,
		},
		{
			code: dedent /* typescript */ `
				import 'zod/mini';
			`,
			errors: [getError('zod/mini', 'src/client.ts > src/format.ts > config.ts')],
			filename: getPath('aliases/config.ts'),
			name: 'a file behind an exact alias, reached through two files',
			options: OPTIONS,
		},
		{
			code: dedent /* typescript */ `
				import 'zod';
			`,
			errors: [getError('zod', 'src/client.ts > src/format.ts > src/lazy.ts')],
			filename: getPath('aliases/src/lazy.ts'),
			name: 'a file reached through a dynamic import',
			options: OPTIONS,
		},
		{
			code: dedent /* typescript */ `
				import 'zod';
			`,
			errors: [getError('zod', 'src/client.ts')],
			filename: getPath('conditions/src/client.ts'),
			name: 'an export with conditions, one of which points at a missing file',
			options: OPTIONS,
		},
	],
	valid: [
		{
			code: dedent /* typescript */ `
				import type { Schema } from 'zod/v4';
				import { type Locale } from 'zod/locales';
				export type { Core } from 'zod/v4/core';
				export type * from 'zod';
			`,
			filename: getPath('aliases/src/client.ts'),
			name: 'type-only imports and re-exports',
			options: OPTIONS,
		},
		{
			code: dedent /* typescript */ `
				import { format } from 'zod-format';
				export const zod = 1;
				export const load = async (zod) => import(zod);
			`,
			filename: getPath('aliases/src/client.ts'),
			name: 'other modules, and a dynamic import of a variable',
			options: OPTIONS,
		},
		{
			code: dedent /* typescript */ `
				import { z } from 'zod';
			`,
			filename: getPath('aliases/src/schema.ts'),
			name: 'a file that the client imports only for its types',
			options: OPTIONS,
		},
		{
			code: dedent /* typescript */ `
				import { z } from 'zod';
			`,
			filename: getPath('no-client/src/index.ts'),
			name: 'a package without the export',
			options: OPTIONS,
		},
		{
			code: dedent /* typescript */ `
				import { z } from 'zod';
			`,
			filename: getPath('aliases/src/unsaved.ts'),
			name: 'a file that is not saved yet',
			options: OPTIONS,
		},
		{
			code: dedent /* typescript */ `
				import { z } from 'zod';
			`,
			filename: '/scripts/schema.ts',
			name: 'a file outside a package',
			options: OPTIONS,
		},
		{
			code: dedent /* typescript */ `
				import { z } from 'zod';
			`,
			filename: getPath('aliases/src/client.ts'),
			name: 'no restrictions',
		},
	],
});
