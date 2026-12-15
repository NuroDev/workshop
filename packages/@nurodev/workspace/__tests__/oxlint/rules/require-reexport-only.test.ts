import { it } from 'vite-plus/test';

import { requireReexportOnly } from '#/oxlint/rules/require-reexport-only.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const OPTIONS = [{ from: '@getcirrus/pds' }];

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/require-reexport-only']).toBe('error');
});

ruleTester.run('require-reexport-only', requireReexportOnly, {
	invalid: [
		{
			code: "export { default } from '@getcirrus/pds'; export const VERSION = 1;",
			errors: [
				{ data: { from: '@getcirrus/pds' }, messageId: 'requireReexportOnly' },
			],
			filename: 'index.ts',
			name: 'a declaration beside the re-export',
			options: OPTIONS,
		},
		{
			code: "import pds from '@getcirrus/pds'; export default pds;",
			errors: 2,
			filename: 'index.ts',
			name: 'an import that is exported again',
			options: OPTIONS,
		},
		{
			code: "export { default } from '@getcirrus/pds'; export { middleware } from './middleware.ts';",
			errors: 1,
			filename: 'index.ts',
			name: 'a re-export of another module',
			options: OPTIONS,
		},
		{
			code: "// export { default } from '@getcirrus/pds';",
			errors: [{ messageId: 'missingReexport' }],
			filename: 'index.ts',
			name: 'a file that only a comment fills',
			options: OPTIONS,
		},
	],
	valid: [
		{
			code: "export { default, AccountDurableObject } from '@getcirrus/pds';",
			filename: 'index.ts',
			name: 'a named re-export',
			options: OPTIONS,
		},
		{
			code: "export * from '@getcirrus/pds'; export type { Env } from '@getcirrus/pds';",
			filename: 'index.ts',
			name: 'a re-export of everything and of a type',
			options: OPTIONS,
		},
		{
			code: 'export const VERSION = 1;',
			filename: 'index.ts',
			name: 'a file that the lint config names no package for',
		},
	],
});
