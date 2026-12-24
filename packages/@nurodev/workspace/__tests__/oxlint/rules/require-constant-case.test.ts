import { requireConstantCase } from '#/oxlint/rules/require-constant-case.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('require-constant-case', requireConstantCase, {
	invalid: [
		{
			code: dedent /* javascript */ `
				const apiUrl = 'https://example.com';
			`,
			errors: [
				{
					data: {
						name: 'apiUrl',
					},
					messageId: 'requireConstantCase',
				},
			],
			filename: 'constants.ts',
			name: 'a camelCase string constant',
		},
		{
			code: dedent /* javascript */ `
				export const maxRetries = 3;
			`,
			errors: 1,
			filename: 'constants.ts',
			name: 'an exported number constant',
		},
		{
			code: dedent /* javascript */ `
				const Limit = 10n,
					pattern = /a/u,
					greeting = \`hello\`;
			`,
			errors: 3,
			filename: 'constants.ts',
			name: 'a bigint, a regular expression and a static template',
		},
		{
			code: dedent /* javascript */ `
				const mode = 'dark' as const;
				const size = 4 satisfies number;
			`,
			errors: 2,
			filename: 'constants.ts',
			name: 'a literal behind a type assertion',
		},
		{
			code: dedent /* javascript */ `
				const MAX__RETRIES = 3;
				const _MAX = 3;
				const MAX_ = 3;
			`,
			errors: 3,
			filename: 'constants.ts',
			name: 'names with stray underscores',
		},
		{
			code: dedent /* javascript */ `
				const maxRetries: number = 3;
				retry(maxRetries);
			`,
			errors: 1,
			filename: 'constants.ts',
			name: 'a constant with a type annotation',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				const API_URL = 'https://example.com';
				export const MAX_RETRIES = 3;
				const V2 = 2;
				const PATTERN = /a/u;
			`,
			filename: 'constants.ts',
			name: 'UPPER_SNAKE_CASE constants',
		},
		{
			code: dedent /* javascript */ `
				const UserSchema = z.object({});
				const app = new Hono();
				const sourceFile = getFile();
				const names = [];
				const options = {};
			`,
			filename: 'constants.ts',
			name: 'constants that do not hold a primitive literal',
		},
		{
			code: dedent /* javascript */ `
				const greeting = \`hello \${name}\`;
				const enabled = true;
				const nothing = null;
			`,
			filename: 'constants.ts',
			name: 'a computed template, a boolean and a null',
		},
		{
			code: dedent /* javascript */ `
				function getUrl() {
					const baseUrl = 'https://example.com';
					return baseUrl;
				}
				if (ok) {
					const retries = 3;
				}
			`,
			filename: 'constants.ts',
			name: 'constants that are not at the module level',
		},
		{
			code: dedent /* javascript */ `
				let counter = 0;
				var legacy = 'x';
				const { length } = 'abc';
				export default 3;
			`,
			filename: 'constants.ts',
			name: 'bindings that are reassigned or destructured',
		},
		{
			code: dedent /* javascript */ `
				declare const version: string;
				for (const index = 0; ;) {}
			`,
			filename: 'constants.ts',
			name: 'a constant with no initializer, and one in a loop head',
		},
	],
});
