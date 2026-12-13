import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { RuleTester } from 'vite-plus/lint/plugins-dev';
import { afterAll, describe, expect, it } from 'vite-plus/test';

import plugin from '#/oxlint/plugin.ts';
import { noObjectSpread } from '#/oxlint/rules/no-object-spread.ts';
import { preferImportAlias } from '#/oxlint/rules/prefer-import-alias.ts';
import { preferSatisfies } from '#/oxlint/rules/prefer-satisfies.ts';
import { oxlint } from '#/vite-plus/index.ts';

RuleTester.describe = describe;
RuleTester.it = it;

const FIXTURE_ROOT = mkdtempSync(join(tmpdir(), 'oxlint-plugin-'));
const ALIASED_PACKAGE = join(FIXTURE_ROOT, 'aliased');
const NESTED_PACKAGE = join(ALIASED_PACKAGE, 'src', 'nested');
const PLAIN_PACKAGE = join(FIXTURE_ROOT, 'plain');

type ImportTarget = string | { default: string };

/**
 * Writes a `package.json` into a fixture directory, creating the directory first.
 *
 * @param directory Absolute directory of the fixture package
 * @param imports The `imports` field of the manifest
 */
function writeManifest(directory: string, imports: Record<string, ImportTarget>): void {
	mkdirSync(directory, { recursive: true });
	writeFileSync(join(directory, 'package.json'), JSON.stringify({ imports }));
}

writeManifest(ALIASED_PACKAGE, {
	'#/*': './src/*',
	'#/conditional/*': { default: './conditional/*' },
	'#/exact': './exact.ts',
	'#/tests/*': './__tests__/*',
	'#/utils/*': './src/utils/*',
});
writeManifest(NESTED_PACKAGE, {});
writeManifest(PLAIN_PACKAGE, {});

afterAll(() => {
	rmSync(FIXTURE_ROOT, {
		force: true,
		recursive: true,
	});
});

const sourceFile = join(ALIASED_PACKAGE, 'src', 'feature', 'index.ts');
const testFile = join(ALIASED_PACKAGE, '__tests__', 'feature.test.ts');

describe('nurodev plugin', () => {
	it('is registered in the shared preset under its own name', () => {
		expect(plugin.meta?.name).toBe('nurodev');
		expect(oxlint.jsPlugins).toContainEqual({
			name: 'nurodev',
			specifier: import.meta.resolve('@nurodev/workspace/oxlint/plugin'),
		});
	});

	it('errors on object spread', () => {
		expect(oxlint.rules['nurodev/no-object-spread']).toBe('error');
	});

	it('warns on type assertions', () => {
		expect(oxlint.rules['nurodev/prefer-satisfies']).toBe('warn');
	});

	it('warns on relative imports an alias covers', () => {
		expect(oxlint.rules['nurodev/prefer-import-alias']).toBe('warn');
	});
});

new RuleTester().run('no-object-spread', noObjectSpread, {
	invalid: [
		{
			code: 'const copy = { ...original };',
			errors: [{ messageId: 'noObjectSpread' }],
			name: 'a copy',
		},
		{
			code: 'const merged = { ...defaults, name, ...overrides };',
			errors: 2,
			name: 'every spread in a merge',
		},
		{
			code: 'const task = { command, ...(dependsOn && { dependsOn }) };',
			errors: 1,
			name: 'a conditional spread',
		},
		{
			code: 'const config = { options: { ...base.options, strict: true } };',
			errors: 1,
			name: 'a spread in a nested object',
		},
		{
			code: 'call({ ...options });',
			errors: 1,
			name: 'a spread in an argument',
		},
	],
	valid: [
		{
			code: 'const config = { name, options: base.options };',
			name: 'explicit properties',
		},
		{
			code: 'const all = [...first, ...second];',
			name: 'an array spread',
		},
		{
			code: 'call(...args);',
			name: 'an argument spread',
		},
		{
			code: 'const { name, ...rest } = user;',
			name: 'object rest destructuring',
		},
		{
			code: 'function pick({ name, ...rest }) { return rest; }',
			name: 'object rest in a parameter',
		},
	],
});

new RuleTester().run('prefer-import-alias', preferImportAlias, {
	invalid: [
		{
			code: "import { helper } from './helper.ts';",
			errors: [
				{
					data: { alias: '#/feature/helper.ts', specifier: './helper.ts' },
					messageId: 'preferAlias',
				},
			],
			filename: sourceFile,
			name: 'a sibling import',
			output: "import { helper } from '#/feature/helper.ts';",
		},
		{
			code: "import { other } from '../other/index.ts';",
			errors: 1,
			filename: sourceFile,
			name: 'a parent import',
			output: "import { other } from '#/other/index.ts';",
		},
		{
			code: "import { format } from '../utils/format.ts';",
			errors: 1,
			filename: sourceFile,
			name: 'an import the most specific alias wins',
			output: "import { format } from '#/utils/format.ts';",
		},
		{
			code: "import { feature } from '../src/feature/index.ts';",
			errors: 1,
			filename: testFile,
			name: 'an import that crosses from one aliased directory into another',
			output: "import { feature } from '#/feature/index.ts';",
		},
		{
			code: "import { setup } from './setup.ts';",
			errors: 1,
			filename: testFile,
			name: 'an import inside a second aliased directory',
			output: "import { setup } from '#/tests/setup.ts';",
		},
		{
			code: 'import { helper } from "./helper.ts";',
			errors: 1,
			filename: sourceFile,
			name: 'a double-quoted import, keeping its quotes',
			output: 'import { helper } from "#/feature/helper.ts";',
		},
		{
			code: "import schema from './schema.sql?raw';",
			errors: 1,
			filename: sourceFile,
			name: 'an import with a query suffix, keeping the suffix',
			output: "import schema from '#/feature/schema.sql?raw';",
		},
		{
			code: "import type { Helper } from './helper.ts';",
			errors: 1,
			filename: sourceFile,
			name: 'a type-only import',
			output: "import type { Helper } from '#/feature/helper.ts';",
		},
		{
			code: "import './side-effect.ts';",
			errors: 1,
			filename: sourceFile,
			name: 'a side-effect import',
			output: "import '#/feature/side-effect.ts';",
		},
		{
			code: "export { helper } from './helper.ts';",
			errors: 1,
			filename: sourceFile,
			name: 'a named re-export',
			output: "export { helper } from '#/feature/helper.ts';",
		},
		{
			code: "export * from './helper.ts';",
			errors: 1,
			filename: sourceFile,
			name: 'a star re-export',
			output: "export * from '#/feature/helper.ts';",
		},
		{
			code: "const helper = await import('./helper.ts');",
			errors: 1,
			filename: sourceFile,
			name: 'a dynamic import',
			output: "const helper = await import('#/feature/helper.ts');",
		},
	],
	valid: [
		{
			code: "import { helper } from '#/feature/helper.ts';",
			filename: sourceFile,
			name: 'an aliased import',
		},
		{
			code: "import { readFileSync } from 'node:fs';",
			filename: sourceFile,
			name: 'a builtin import',
		},
		{
			code: "import { z } from 'zod';",
			filename: sourceFile,
			name: 'a bare package import',
		},
		{
			code: "import pkg from '../../package.json' with { type: 'json' };",
			filename: sourceFile,
			name: 'a relative import of a file no alias covers',
		},
		{
			code: "import { exact } from '../../exact.ts';",
			filename: sourceFile,
			name: 'a relative import whose only alias is not a wildcard',
		},
		{
			code: "import { value } from '../../conditional/value.ts';",
			filename: sourceFile,
			name: 'a relative import whose only alias has a conditional target',
		},
		{
			code: "import { helper } from './helper.ts';",
			filename: join(PLAIN_PACKAGE, 'src', 'index.ts'),
			name: 'a relative import in a package with no aliases',
		},
		{
			code: "import { helper } from './helper.ts';",
			filename: join(NESTED_PACKAGE, 'index.ts'),
			name: 'a relative import in a nested package, which ignores the outer aliases',
		},
		{
			code: 'const helper = await import(path);',
			filename: sourceFile,
			name: 'a dynamic import of a computed specifier',
		},
		{
			code: 'export const helper = 1;',
			filename: sourceFile,
			name: 'an export with no source',
		},
	],
});

new RuleTester().run('prefer-satisfies', preferSatisfies, {
	invalid: [
		{
			code: "const config = { name: 'a' } as Config;",
			errors: [{ messageId: 'preferSatisfies' }],
			filename: 'config.ts',
			name: 'an `as` assertion',
		},
		{
			code: "const config = <Config>{ name: 'a' };",
			errors: 1,
			filename: 'config.ts',
			name: 'an angle-bracket assertion',
		},
		{
			code: 'const names = [] as Array<string>;',
			errors: 1,
			filename: 'names.ts',
			name: 'an assertion to a generic type',
		},
		{
			code: "const name = 'a' as string;",
			errors: 1,
			filename: 'name.ts',
			name: 'an assertion to a keyword type',
		},
		{
			code: "call({ name: 'a' } as Config);",
			errors: 1,
			filename: 'call.ts',
			name: 'an assertion in an argument',
		},
		{
			code: "const config = { name: 'a' } as const as Config;",
			errors: 1,
			filename: 'config.ts',
			name: 'an assertion after `as const`',
		},
	],
	valid: [
		{
			code: "const config = { name: 'a' } satisfies Config;",
			filename: 'config.ts',
			name: 'a `satisfies` expression',
		},
		{
			code: "const config: Config = { name: 'a' };",
			filename: 'config.ts',
			name: 'a type annotation',
		},
		{
			code: "const names = ['a', 'b'] as const;",
			filename: 'names.ts',
			name: 'an `as const` assertion',
		},
		{
			code: "const names = <const>['a', 'b'];",
			filename: 'names.ts',
			name: 'an angle-bracket const assertion',
		},
		{
			code: "const names = ['a', 'b'] as const satisfies Array<string>;",
			filename: 'names.ts',
			name: '`as const` followed by `satisfies`',
		},
		{
			code: 'const manifest = JSON.parse(text) as unknown;',
			filename: 'manifest.ts',
			name: 'an assertion to `unknown`',
		},
		{
			code: 'const value = input as any;',
			filename: 'value.ts',
			name: 'an assertion to `any`',
		},
		{
			code: "import * as path from 'node:path';",
			filename: 'path.ts',
			name: 'a namespace import',
		},
	],
});
