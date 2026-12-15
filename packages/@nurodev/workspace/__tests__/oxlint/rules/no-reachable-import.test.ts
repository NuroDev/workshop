import { it } from 'vite-plus/test';

import { noReachableImport } from '#/oxlint/rules/no-reachable-import.ts';
import { createFixture } from '#/tests/oxlint/fixture.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const OPTIONS = [{ packages: ['zod'] }];

const resolveFixture = createFixture({
	'__tests__/helper.ts': "import 'zod';",
	'package.json': JSON.stringify({
		imports: { '#/*': './src/*', '#/tests/*': './__tests__/*' },
	}),
	'packages/shared/package.json': JSON.stringify({
		exports: {
			'.': './src/index.ts',
			'./missing': './src/missing.ts',
			'./small': './src/small.ts',
		},
		name: '@scope/shared',
	}),
	'packages/shared/src/index.ts': "export { z } from 'zod';",
	'packages/shared/src/small.ts': 'export const SIZE = 1;',
	'packages/unnamed/package.json': '{}',
	'pnpm-workspace.yaml': '',
	'src/barrel.ts': "export * from './schema.ts';",
	'src/cycle.ts': "import './cycle.ts'; import 'hono';",
	'src/schema.ts': "import { z } from 'zod'; export const UserSchema = z.string();",
	'src/types.ts':
		"import type { z } from 'zod'; export type { User } from './schema.ts';",
});
const filename = resolveFixture('src/client.ts');

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/no-reachable-import']).toBe('error');
});

ruleTester.run('no-reachable-import', noReachableImport, {
	invalid: [
		{
			code: "import { z } from 'zod';",
			errors: [
				{ data: { name: 'zod', path: 'zod' }, messageId: 'noReachableImport' },
			],
			filename,
			name: 'a direct import',
			options: OPTIONS,
		},
		{
			code: "import { z } from 'zod/mini';",
			errors: 1,
			filename,
			name: 'a subpath of the package',
			options: OPTIONS,
		},
		{
			code: "import { UserSchema } from '#/barrel.ts';",
			errors: [
				{
					data: { name: 'zod', path: '#/barrel.ts -> ./schema.ts -> zod' },
					messageId: 'noReachableImport',
				},
			],
			filename,
			name: 'an import through an alias and a re-export',
			options: OPTIONS,
		},
		{
			code: "import '#/tests/helper.ts';",
			errors: 1,
			filename,
			name: 'an import through the longest alias that matches',
			options: OPTIONS,
		},
		{
			code: "export { UserSchema } from './schema.ts';",
			errors: 1,
			filename,
			name: 'a re-export',
			options: OPTIONS,
		},
		{
			code: "import { z } from '@scope/shared';",
			errors: [
				{
					data: { name: 'zod', path: '@scope/shared -> zod' },
					messageId: 'noReachableImport',
				},
			],
			filename,
			name: 'an import through another workspace',
			options: OPTIONS,
		},
	],
	valid: [
		{
			code: "import type { User } from './schema.ts'; export type { User } from './schema.ts'; import { name } from './types.ts';",
			filename,
			name: 'types, which do not exist at runtime',
			options: OPTIONS,
		},
		{
			code: "import './cycle.ts'; import 'zodiac'; export const VERSION = 1;",
			filename,
			name: 'a cycle, and a package whose name only starts the same',
			options: OPTIONS,
		},
		{
			code: "import './missing.ts'; import '~/missing.ts'; import '#missing';",
			filename,
			name: 'files that do not exist',
			options: OPTIONS,
		},
		{
			code: "import '@scope/shared/small'; import '@scope/shared/missing'; import '@scope/shared/unknown'; import '@scope/shared-other';",
			filename,
			name: 'a workspace that does not load the package, and subpaths that lead nowhere',
			options: OPTIONS,
		},
		{
			code: "import { z } from 'zod';",
			filename,
			name: 'a file that the lint config names no package for',
		},
	],
});
