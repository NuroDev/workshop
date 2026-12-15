import { it } from 'vite-plus/test';

import { noResultUnwrap } from '#/oxlint/rules/result/no-result-unwrap.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/result/no-result-unwrap']).toBe('error');
});

it('is off in tests', ({ expect }) => {
	expect(oxlint.overrides).toContainEqual(
		expect.objectContaining({
			files: ['**/__tests__/**'],
			rules: expect.objectContaining({ 'nurodev/result/no-result-unwrap': 'off' }),
		}),
	);
});

ruleTester.run('result/no-result-unwrap', noResultUnwrap, {
	invalid: [
		{
			code: 'const user = loadUser().unwrap();',
			errors: [{ messageId: 'noResultUnwrap' }],
			filename: 'user.ts',
			name: 'an unwrap',
		},
		{
			code: "const user = result.unwrap('the user loads');",
			errors: 1,
			filename: 'user.ts',
			name: 'an unwrap with a message',
		},
		{
			code: 'const user = (await fetchBody(url)).map(readUser).unwrap();',
			errors: 1,
			filename: 'user.ts',
			name: 'an unwrap at the end of a chain',
		},
		{
			code: 'const user = result?.unwrap();',
			errors: 1,
			filename: 'user.ts',
			name: 'an optional unwrap',
		},
	],
	valid: [
		{
			code: 'const user = result.unwrapOr(FALLBACK_USER);',
			filename: 'user.ts',
			name: 'an unwrap with a fallback',
		},
		{
			code: 'const user = result.match({ err: () => null, ok: (value) => value });',
			filename: 'user.ts',
			name: 'a match',
		},
		{
			code: 'const user = unwrap(result); const read = result.unwrap; const other = result[unwrap]();',
			filename: 'user.ts',
			name: 'a plain function, a reference and a computed member',
		},
	],
});
