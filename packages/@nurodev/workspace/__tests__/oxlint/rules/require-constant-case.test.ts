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
			filename: 'constants.mts',
			name: 'a camelCase string constant',
			output: dedent /* javascript */ `
				const API_URL = 'https://example.com';
			`,
		},
		{
			code: dedent /* javascript */ `
				export const maxRetries = 3;
			`,
			errors: 1,
			filename: 'constants.ts',
			name: 'an exported number constant',
			output: null,
		},
		{
			code: dedent /* javascript */ `
				const Limit = 10n,
					pattern = /a/u,
					greeting = \`hello\`;
			`,
			errors: 3,
			filename: 'constants.mts',
			name: 'a bigint, a regular expression and a static template',
			output: dedent /* javascript */ `
				const LIMIT = 10n,
					PATTERN = /a/u,
					GREETING = \`hello\`;
			`,
		},
		{
			code: dedent /* javascript */ `
				const mode = 'dark' as const;
				const size = 4 satisfies number;
			`,
			errors: 2,
			filename: 'constants.mts',
			name: 'a literal behind a type assertion',
			output: dedent /* javascript */ `
				const MODE = 'dark' as const;
				const SIZE = 4 satisfies number;
			`,
		},
		{
			code: dedent /* javascript */ `
				const MAX__RETRIES = 3;
				const _MAX = 3;
				const MAX_ = 3;
			`,
			errors: 3,
			filename: 'constants.mts',
			name: 'names with stray underscores',
			output: dedent /* javascript */ `
				const MAX_RETRIES = 3;
				const _MAX = 3;
				const MAX = 3;
			`,
		},
		{
			code: dedent /* javascript */ `
				const maxRetries: number = 3;
				retry(maxRetries);
			`,
			errors: 1,
			filename: 'constants.mts',
			name: 'a constant with a type annotation',
			output: dedent /* javascript */ `
				const MAX_RETRIES: number = 3;
				retry(MAX_RETRIES);
			`,
		},
		{
			code: dedent /* javascript */ `
				const apiURLBase = '/api';
				const sha256Hash = 'abc';
			`,
			errors: 2,
			filename: 'constants.mts',
			name: 'names with an acronym or a digit',
			output: dedent /* javascript */ `
				const API_URL_BASE = '/api';
				const SHA256_HASH = 'abc';
			`,
		},
		{
			code: dedent /* javascript */ `
				const _maxRetries = 3;
				const price$ = 3;
			`,
			errors: 2,
			filename: 'constants.mts',
			name: 'names that have no constant case',
			output: null,
		},
		{
			code: dedent /* typescript */ `
				const maxRetries = 3;
				const options = { maxRetries, limit: maxRetries };
				const copy = { maxRetries: options.maxRetries };
				type Retries = typeof maxRetries;
				function retry(count = maxRetries) {
					return \`\${maxRetries}\`;
				}
				export default maxRetries;
			`,
			errors: 1,
			filename: 'constants.ts',
			name: 'a constant with references of each kind',
			output: dedent /* typescript */ `
				const MAX_RETRIES = 3;
				const options = { maxRetries: MAX_RETRIES, limit: MAX_RETRIES };
				const copy = { maxRetries: options.maxRetries };
				type Retries = typeof MAX_RETRIES;
				function retry(count = MAX_RETRIES) {
					return \`\${MAX_RETRIES}\`;
				}
				export default MAX_RETRIES;
			`,
		},
		{
			code: dedent /* javascript */ `
				const Tag = 'div';
				export default <Tag>text</Tag>;
			`,
			errors: 1,
			filename: 'tag.jsx',
			name: 'a constant that JSX uses as a tag',
			output: dedent /* javascript */ `
				const TAG = 'div';
				export default <TAG>text</TAG>;
			`,
		},
		{
			code: dedent /* javascript */ `
				const maxRetries = 3;
				function retry(maxRetries) {
					return maxRetries;
				}
			`,
			errors: 1,
			filename: 'constants.mjs',
			name: 'a constant that a parameter shadows',
			output: dedent /* javascript */ `
				const MAX_RETRIES = 3;
				function retry(maxRetries) {
					return maxRetries;
				}
			`,
		},
		{
			code: dedent /* javascript */ `
				const maxRetries = 3;
				export { maxRetries };
			`,
			errors: 1,
			filename: 'constants.ts',
			name: 'a constant that an export list names',
			output: null,
		},
		{
			code: dedent /* javascript */ `
				const maxRetries = 3;
			`,
			errors: 1,
			filename: 'constants.js',
			name: 'a constant in a script, which other scripts can see',
			output: null,
		},
		{
			code: dedent /* javascript */ `
				const apiUrl = 'https://example.com';
				export {};
			`,
			errors: 1,
			filename: 'page.astro',
			name: 'a constant that a template may use',
			output: null,
		},
		{
			code: dedent /* javascript */ `
				const maxSize = 1;
				const MaxSize = 2;
			`,
			errors: 2,
			filename: 'constants.mjs',
			name: 'two constants with the same constant case',
			output: dedent /* javascript */ `
				const MAX_SIZE = 1;
				const MaxSize = 2;
			`,
		},
		{
			code: dedent /* javascript */ `
				const maxRetries = 3;
				function retry(MAX_RETRIES) {
					return maxRetries + MAX_RETRIES;
				}
			`,
			errors: 1,
			filename: 'constants.mjs',
			name: 'a constant whose new name is in use',
			output: null,
		},
		{
			code: dedent /* javascript */ `
				const url = 'https://example.com';
			`,
			errors: 1,
			filename: 'constants.mjs',
			name: 'a constant whose new name is a global',
			output: null,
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
