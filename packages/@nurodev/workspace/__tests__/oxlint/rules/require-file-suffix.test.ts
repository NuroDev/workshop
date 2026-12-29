import type { Options } from 'vite-plus/lint/plugins';

import { requireFileSuffix } from '#/oxlint/rules/require-file-suffix.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

const CODE = dedent /* javascript */ `
	export const a = 1;
`;

const OPTIONS = [
	{
		suffixes: [
			{
				folder: 'schemas',
				suffix: 'schema',
			},
			{
				folder: 'src/workers',
				suffix: 'worker',
			},
			{
				folder: 'workflows',
				suffix: 'workflow',
			},
		],
	},
] satisfies Options;

ruleTester.run('require-file-suffix', requireFileSuffix, {
	invalid: [
		{
			code: CODE,
			errors: [
				{
					data: {
						folder: 'schemas',
						suffix: 'schema',
					},
					messageId: 'requireFileSuffix',
				},
			],
			filename: '/packages/example/src/schemas/user.ts',
			name: 'a file without its folder suffix',
			options: OPTIONS,
		},
		{
			code: CODE,
			errors: 1,
			filename: '/packages/example/src/schemas/auth/session.ts',
			name: 'a file nested below the folder',
			options: OPTIONS,
		},
		{
			code: CODE,
			errors: 1,
			filename: '/packages/example/src/schemas/userschema.ts',
			name: 'a suffix without its leading dot',
			options: OPTIONS,
		},
		{
			code: CODE,
			errors: [
				{
					data: {
						folder: 'schemas',
						suffix: 'schema',
					},
					messageId: 'requireFileSuffix',
				},
			],
			filename: '/packages/example/src/workflows/schemas/params.workflow.ts',
			name: 'a file where the nearest folder sets the suffix',
			options: OPTIONS,
		},
		{
			code: CODE,
			errors: [
				{
					data: {
						folder: 'src/workers',
						suffix: 'worker',
					},
					messageId: 'requireFileSuffix',
				},
			],
			filename: '/workers/example/src/workers/api.ts',
			name: 'a file in a nested folder run',
			options: OPTIONS,
		},
		{
			code: CODE,
			errors: 1,
			filename: String.raw`C:\workers\example\src\schemas\user.ts`,
			name: 'a Windows path',
			options: OPTIONS,
		},
		{
			code: CODE,
			errors: 1,
			filename: 'src/schemas/user.ts',
			name: 'a relative path',
			options: OPTIONS,
		},
	],
	valid: [
		{
			code: CODE,
			filename: '/packages/example/src/schemas/user.schema.ts',
			name: 'a file with its folder suffix',
			options: OPTIONS,
		},
		{
			code: CODE,
			filename: '/packages/example/src/schemas/form.schema.tsx',
			name: 'a file with the suffix and another extension',
			options: OPTIONS,
		},
		{
			code: CODE,
			filename: '/packages/example/src/workflows/forward-roles.workflow.ts',
			name: 'a file with a second configured suffix',
			options: OPTIONS,
		},
		{
			code: CODE,
			filename: '/packages/example/src/lib/user.ts',
			name: 'a file outside every configured folder',
			options: OPTIONS,
		},
		{
			code: CODE,
			filename: '/packages/example/src/schemas.ts',
			name: 'a file named like a configured folder',
			options: OPTIONS,
		},
		{
			code: CODE,
			filename: '/workers/example/src/workers/api.worker.ts',
			name: 'a file with the suffix of a nested folder run',
			options: OPTIONS,
		},
		{
			code: CODE,
			filename: '/workers/example/src/index.ts',
			name: 'a folder that matches only part of a nested folder run',
			options: OPTIONS,
		},
		{
			code: CODE,
			filename: '/workers/example/lib/workers/api.ts',
			name: 'the last folder of a run without the folders before it',
			options: OPTIONS,
		},
		{
			code: CODE,
			filename: '/packages/example/src/schemas/user.ts',
			name: 'no configured suffixes',
		},
	],
});
