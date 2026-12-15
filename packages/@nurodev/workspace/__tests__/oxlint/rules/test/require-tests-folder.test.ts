import { it } from 'vite-plus/test';

import { requireTestsFolder } from '#/oxlint/rules/test/require-tests-folder.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const CODE = "it('works', () => {});";

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/test/require-tests-folder']).toBe('error');
});

ruleTester.run('test/require-tests-folder', requireTestsFolder, {
	invalid: [
		{
			code: CODE,
			errors: [{ messageId: 'requireTestsFolder' }],
			filename: '/packages/utils/src/queues.test.ts',
			name: 'a test beside its source',
		},
		{
			code: CODE,
			errors: 1,
			filename: '/packages/utils/tests/queues.test.tsx',
			name: 'a test in a folder with another name',
		},
		{
			code: CODE,
			errors: 1,
			filename: '/packages/utils/my__tests__/queues.test.mjs',
			name: 'a folder whose name only ends in `__tests__`',
		},
	],
	valid: [
		{
			code: CODE,
			filename: '/packages/utils/__tests__/queues.test.ts',
			name: 'a test in `__tests__`',
		},
		{
			code: CODE,
			filename: '/packages/utils/__tests__/schemas/queues.test.ts',
			name: 'a test nested in `__tests__`',
		},
		{
			code: CODE,
			filename: '/packages/utils/src/queues.ts',
			name: 'a file that is not a test',
		},
	],
});
