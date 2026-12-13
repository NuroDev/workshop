import { it } from 'vite-plus/test';

import { requireJsdoc } from '#/oxlint/rules/require-jsdoc.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/require-jsdoc']).toBe('error');
});

ruleTester.run('require-jsdoc', requireJsdoc, {
	invalid: [
		{
			code: 'export function getUser() {}',
			errors: [
				{
					data: { kind: 'function', name: 'getUser' },
					messageId: 'requireJsdoc',
				},
			],
			filename: 'user.ts',
			name: 'an exported function',
		},
		{
			code: 'export class User {}',
			errors: [
				{ data: { kind: 'class', name: 'User' }, messageId: 'requireJsdoc' },
			],
			filename: 'user.ts',
			name: 'an exported class',
		},
		{
			code: 'export const getUser = () => {};',
			errors: 1,
			filename: 'user.ts',
			name: 'an exported arrow function',
		},
		{
			code: 'export const getUser = function () {};',
			errors: 1,
			filename: 'user.ts',
			name: 'an exported function expression',
		},
		{
			code: 'export const User = class {};',
			errors: 1,
			filename: 'user.ts',
			name: 'an exported class expression',
		},
		{
			code: 'export default function getUser() {}',
			errors: 1,
			filename: 'user.ts',
			name: 'a default-exported function',
		},
		{
			code: 'export default () => {};',
			errors: [
				{
					data: { kind: 'function', name: 'default' },
					messageId: 'requireJsdoc',
				},
			],
			filename: 'user.ts',
			name: 'an anonymous default export',
		},
		{
			code: 'function getUser() {}\nexport { getUser };',
			errors: 1,
			filename: 'user.ts',
			name: 'a function exported by a specifier',
		},
		{
			code: 'class User {}\nexport default User;',
			errors: 1,
			filename: 'user.ts',
			name: 'a class exported by a default reference',
		},
		{
			code: '// Gets a user.\nexport function getUser() {}',
			errors: 1,
			filename: 'user.ts',
			name: 'a line comment',
		},
		{
			code: '/* Gets a user. */\nexport function getUser() {}',
			errors: 1,
			filename: 'user.ts',
			name: 'a block comment that is not JSDoc',
		},
		{
			code: '/** Gets a user. */\nexport function getUser() {}\nexport function getPost() {}',
			errors: [
				{
					data: { kind: 'function', name: 'getPost' },
					messageId: 'requireJsdoc',
				},
			],
			filename: 'user.ts',
			name: 'a JSDoc comment on a different function',
		},
		{
			code: 'export function getUser(id: string): void;\nexport function getUser(id?: string): void {}',
			errors: 1,
			filename: 'user.ts',
			name: 'an undocumented overload signature',
		},
	],
	valid: [
		{
			code: '/** Gets a user. */\nexport function getUser() {}',
			filename: 'user.ts',
			name: 'a documented function',
		},
		{
			code: '/** A user. */\nexport class User {}',
			filename: 'user.ts',
			name: 'a documented class',
		},
		{
			code: '/** Gets a user. */\nexport const getUser = () => {};',
			filename: 'user.ts',
			name: 'a documented arrow function',
		},
		{
			code: '/** Gets a user. */\nexport default function () {}',
			filename: 'user.ts',
			name: 'a documented default export',
		},
		{
			code: '/** Gets a user. */\nfunction getUser() {}\nexport { getUser };',
			filename: 'user.ts',
			name: 'a documented function exported by a specifier',
		},
		{
			code: '/** Gets a user. */\nexport function getUser(id: string): void;\nexport function getUser(id?: string): void {}',
			filename: 'user.ts',
			name: 'an implementation behind a documented overload',
		},
		{
			code: 'function getUser() {}\nclass User {}',
			filename: 'user.ts',
			name: 'a function and a class that are not exported',
		},
		{
			code: "export const NAME = 'a';\nexport const config = { get() {} };",
			filename: 'user.ts',
			name: 'exported values that are not functions or classes',
		},
		{
			code: 'export interface User {}\nexport type Id = string;',
			filename: 'user.ts',
			name: 'exported types',
		},
		{
			code: "export { getUser } from './user.ts';",
			filename: 'index.ts',
			name: 'a re-export',
		},
		{
			code: 'export default defineConfig({});',
			filename: 'config.ts',
			name: 'a default-exported call',
		},
		{
			code: 'export let handler;',
			filename: 'user.ts',
			name: 'an exported variable with no initializer',
		},
	],
});
