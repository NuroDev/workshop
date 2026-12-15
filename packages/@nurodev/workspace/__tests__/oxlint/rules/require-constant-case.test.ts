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
			output: "const API_URL = 'https://example.com';",
		},
		{
			code: 'export const maxRetries = 3;',
			errors: 1,
			filename: 'constants.ts',
			name: 'an exported number constant',
			output: null,
		},
		{
			code: 'const Limit = 10n, pattern = /a/u, greeting = `hello`;',
			errors: 3,
			filename: 'constants.ts',
			name: 'a bigint, a regular expression and a static template',
			output: 'const LIMIT = 10n, PATTERN = /a/u, GREETING = `hello`;',
		},
		{
			code: "const mode = 'dark' as const; const size = 4 satisfies number;",
			errors: 2,
			filename: 'constants.ts',
			name: 'a literal behind a type assertion',
			output: "const MODE = 'dark' as const; const SIZE = 4 satisfies number;",
		},
		{
			code: 'const MAX__RETRIES = 3; const _MAX = 3; const MAX_ = 3;',
			errors: 3,
			filename: 'constants.ts',
			name: 'names with stray underscores',
			output: null,
		},
		{
			code: 'const maxRetries = 3; type Retries = typeof maxRetries; function getRetries(): number { return maxRetries + 1; } const options = { maxRetries, limit: maxRetries };',
			errors: 1,
			filename: 'constants.ts',
			name: 'a constant that a type, a function and a shorthand property read',
			output: 'const MAX_RETRIES = 3; type Retries = typeof MAX_RETRIES; function getRetries(): number { return MAX_RETRIES + 1; } const options = { maxRetries: MAX_RETRIES, limit: MAX_RETRIES };',
		},
		{
			code: 'const maxRetries: number = 3; retry(maxRetries);',
			errors: 1,
			filename: 'constants.ts',
			name: 'a constant with a type annotation',
			output: 'const MAX_RETRIES: number = 3; retry(MAX_RETRIES);',
		},
		{
			code: "const apiURLBase = 'https://example.com'; fetchBody(apiURLBase);",
			errors: 1,
			filename: 'constants.ts',
			name: 'a name with an initialism',
			output: "const API_URL_BASE = 'https://example.com'; fetchBody(API_URL_BASE);",
		},
		{
			code: 'const maxRetries = 3; export { maxRetries };',
			errors: 1,
			filename: 'constants.ts',
			name: 'a constant that an export specifier exports, which has no fix',
			output: null,
		},
		{
			code: 'const maxRetries = 3; const MAX_RETRIES = 5;',
			errors: 1,
			filename: 'constants.ts',
			name: 'a constant whose new name is taken, which has no fix',
			output: null,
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
