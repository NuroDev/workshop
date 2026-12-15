import { it } from 'vite-plus/test';

import { requireConstantCase } from '#/oxlint/rules/require-constant-case.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/require-constant-case']).toBe('error');
});

ruleTester.run('require-constant-case', requireConstantCase, {
	invalid: [
		{
			code: "const apiUrl = 'https://example.com';",
			errors: [{ data: { name: 'apiUrl' }, messageId: 'requireConstantCase' }],
			filename: 'constants.ts',
			name: 'a camelCase string constant',
		},
		{
			code: 'export const maxRetries = 3;',
			errors: 1,
			filename: 'constants.ts',
			name: 'an exported number constant',
		},
		{
			code: 'const Limit = 10n, pattern = /a/u, greeting = `hello`;',
			errors: 3,
			filename: 'constants.ts',
			name: 'a bigint, a regular expression and a static template',
		},
		{
			code: "const mode = 'dark' as const; const size = 4 satisfies number;",
			errors: 2,
			filename: 'constants.ts',
			name: 'a literal behind a type assertion',
		},
		{
			code: 'const MAX__RETRIES = 3; const _MAX = 3; const MAX_ = 3;',
			errors: 3,
			filename: 'constants.ts',
			name: 'names with stray underscores',
		},
	],
	valid: [
		{
			code: "const API_URL = 'https://example.com'; export const MAX_RETRIES = 3; const V2 = 2; const PATTERN = /a/u;",
			filename: 'constants.ts',
			name: 'UPPER_SNAKE_CASE constants',
		},
		{
			code: 'const UserSchema = z.object({}); const app = new Hono(); const sourceFile = getFile(); const names = []; const options = {};',
			filename: 'constants.ts',
			name: 'constants that do not hold a primitive literal',
		},
		{
			code: 'const greeting = `hello ${name}`; const enabled = true; const nothing = null;',
			filename: 'constants.ts',
			name: 'a computed template, a boolean and a null',
		},
		{
			code: "function getUrl() { const baseUrl = 'https://example.com'; return baseUrl; } if (ok) { const retries = 3; }",
			filename: 'constants.ts',
			name: 'constants that are not at the module level',
		},
		{
			code: "let counter = 0; var legacy = 'x'; const { length } = 'abc'; export default 3;",
			filename: 'constants.ts',
			name: 'bindings that are reassigned or destructured',
		},
		{
			code: 'declare const version: string; for (const index = 0; ;) {}',
			filename: 'constants.ts',
			name: 'a constant with no initializer, and one in a loop head',
		},
	],
});
