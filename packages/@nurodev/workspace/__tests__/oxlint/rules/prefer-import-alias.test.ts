import { it } from 'vite-plus/test';

import { getImportAlias, preferImportAlias } from '#/oxlint/rules/prefer-import-alias.ts';
import { createFixture } from '#/tests/oxlint/fixture.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const resolveFixture = createFixture({
	'aliased/package.json': JSON.stringify({
		imports: {
			'#/*': './src/*',
			'#/conditional/*': { default: './conditional/*' },
			'#/exact': './exact.ts',
			'#/tests/*': './__tests__/*',
			'#/utils/*': './src/utils/*',
		},
	}),
	'aliased/src/nested/package.json': '{ "imports": {} }',
	'bare/package.json': '{}',
	'broken/package.json': '{',
	'plain/package.json': '{ "imports": {} }',
	'string-imports/package.json': '{ "imports": "./src/*" }',
});
const sourceFile = resolveFixture('aliased/src/feature/index.ts');
const testFile = resolveFixture('aliased/__tests__/feature.test.ts');

it('is a warning in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/prefer-import-alias']).toBe('warn');
});

it('finds no alias for a file outside every package', ({ expect }) => {
	expect(getImportAlias('./helper.ts', '/index.ts')).toBeUndefined();
});

ruleTester.run('prefer-import-alias', preferImportAlias, {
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
			filename: resolveFixture('plain/src/index.ts'),
			name: 'a relative import in a package with no aliases',
		},
		{
			code: "import { helper } from './helper.ts';",
			filename: resolveFixture('aliased/src/nested/index.ts'),
			name: 'a relative import in a nested package, which ignores the outer aliases',
		},
		{
			code: "import { helper } from './helper.ts';",
			filename: resolveFixture('broken/src/index.ts'),
			name: 'a relative import in a package whose manifest is not JSON',
		},
		{
			code: "import { helper } from './helper.ts';",
			filename: resolveFixture('bare/src/index.ts'),
			name: 'a relative import in a package with no `imports` field',
		},
		{
			code: "import { helper } from './helper.ts';",
			filename: resolveFixture('string-imports/src/index.ts'),
			name: 'a relative import in a package whose `imports` field is not an object',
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
