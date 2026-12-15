import { it } from 'vite-plus/test';

import { noZodInClient } from '#/oxlint/rules/schema/no-zod-in-client.ts';
import { createFixture } from '#/tests/oxlint/fixture.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const resolveFixture = createFixture({
	'__tests__/helper.ts': "import 'zod';",
	'package.json': JSON.stringify({
		exports: { '.': './src/index.ts', './client': './src/client.ts' },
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
	expect(oxlint.rules['nurodev/schema/no-zod-in-client']).toBe('error');
});

ruleTester.run('schema/no-zod-in-client', noZodInClient, {
	invalid: [
		{
			code: "import { z } from 'zod';",
			errors: [{ data: { path: 'zod' }, messageId: 'noZodInClient' }],
			filename,
			name: 'a direct import',
		},
		{
			code: "import { z } from 'zod/mini';",
			errors: 1,
			filename,
			name: 'a subpath of the package',
		},
		{
			code: "import { UserSchema } from '#/barrel.ts';",
			errors: [
				{
					data: { path: '#/barrel.ts -> ./schema.ts -> zod' },
					messageId: 'noZodInClient',
				},
			],
			filename,
			name: 'an import through an alias and a re-export',
		},
		{
			code: "import '#/tests/helper.ts';",
			errors: 1,
			filename,
			name: 'an import through the longest alias that matches',
		},
		{
			code: "export { UserSchema } from './schema.ts';",
			errors: 1,
			filename,
			name: 'a re-export',
		},
		{
			code: "import { z } from '@scope/shared';",
			errors: [
				{
					data: { path: '@scope/shared -> zod' },
					messageId: 'noZodInClient',
				},
			],
			filename,
			name: 'an import through another workspace',
		},
	],
	valid: [
		{
			code: "import type { User } from './schema.ts'; export type { User } from './schema.ts'; import { name } from './types.ts';",
			filename,
			name: 'types, which do not exist at runtime',
		},
		{
			code: "import './cycle.ts'; import 'zodiac'; export const VERSION = 1;",
			filename,
			name: 'a cycle, and a package whose name only starts the same',
		},
		{
			code: "import './missing.ts'; import '~/missing.ts'; import '#missing';",
			filename,
			name: 'files that do not exist',
		},
		{
			code: "import '@scope/shared/small'; import '@scope/shared/missing'; import '@scope/shared/unknown'; import '@scope/shared-other';",
			filename,
			name: 'a workspace that does not load the package, and subpaths that lead nowhere',
		},
		{
			code: "import { z } from 'zod';",
			filename: resolveFixture('src/index.ts'),
			name: 'another entry of the package',
		},
		{
			code: "import { z } from 'zod';",
			filename: resolveFixture('packages/shared/src/client.ts'),
			name: 'a file named `client.ts` that the package does not export',
		},
	],
});
