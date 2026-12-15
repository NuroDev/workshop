import { it } from 'vite-plus/test';

import { requireJsdoc } from '#/oxlint/rules/require-jsdoc.ts';
import { createFixture } from '#/tests/oxlint/fixture.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

const resolveFixture = createFixture({
	'internal/package.json': JSON.stringify({ private: true }),
	'package.json': JSON.stringify({
		exports: {
			'.': './src/index.ts',
			'./package.json': './package.json',
			'./user': './src/user.ts',
		},
		imports: { '#/*': './src/*' },
	}),
	'src/barrel.ts': "export { getPost } from './post.ts'; export * from './index.ts';",
	'src/draft.ts': '',
	'src/index.ts':
		"import { log } from './log.ts'; export * from '#/barrel.ts'; export * as tags from './tag.ts'; export type { Draft } from './draft.ts'; export { z } from 'zod'; log();",
	'src/log.ts': '',
	'src/post.ts': '',
	'src/tag.ts': '',
	'src/user.ts': '',
});
const filename = resolveFixture('src/user.ts');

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
			filename,
			name: 'an exported function',
		},
		{
			code: 'export class User {}',
			errors: [
				{ data: { kind: 'class', name: 'User' }, messageId: 'requireJsdoc' },
			],
			filename,
			name: 'an exported class',
		},
		{
			code: 'export const getUser = () => {};',
			errors: 1,
			filename,
			name: 'an exported arrow function',
		},
		{
			code: 'export const getUser = function () {};',
			errors: 1,
			filename,
			name: 'an exported function expression',
		},
		{
			code: 'export const User = class {};',
			errors: 1,
			filename,
			name: 'an exported class expression',
		},
		{
			code: 'export default function getUser() {}',
			errors: 1,
			filename,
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
			filename,
			name: 'an anonymous default export',
		},
		{
			code: 'function getUser() {}\nexport { getUser };',
			errors: 1,
			filename,
			name: 'a function exported by a specifier',
		},
		{
			code: 'class User {}\nexport default User;',
			errors: 1,
			filename,
			name: 'a class exported by a default reference',
		},
		{
			code: '// Gets a user.\nexport function getUser() {}',
			errors: 1,
			filename,
			name: 'a line comment',
		},
		{
			code: '/* Gets a user. */\nexport function getUser() {}',
			errors: 1,
			filename,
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
			filename,
			name: 'a JSDoc comment on a different function',
		},
		{
			code: 'export function getUser(id: string): void;\nexport function getUser(id?: string): void {}',
			errors: 1,
			filename,
			name: 'an undocumented overload signature',
		},
		...['src/index.ts', 'src/post.ts', 'src/tag.ts'].map((path) => ({
			code: 'export function getUser() {}',
			errors: 1,
			filename: resolveFixture(path),
			name: `a function of ${path}, which an entry point is or re-exports`,
		})),
	],
	valid: [
		{
			code: '/** Gets a user. */\nexport function getUser() {}',
			filename,
			name: 'a documented function',
		},
		{
			code: '/** A user. */\nexport class User {}',
			filename,
			name: 'a documented class',
		},
		{
			code: '/** Gets a user. */\nexport const getUser = () => {};',
			filename,
			name: 'a documented arrow function',
		},
		{
			code: '/** Gets a user. */\nexport default function () {}',
			filename,
			name: 'a documented default export',
		},
		{
			code: '/** Gets a user. */\nfunction getUser() {}\nexport { getUser };',
			filename,
			name: 'a documented function exported by a specifier',
		},
		{
			code: '/** Gets a user. */\nexport function getUser(id: string): void;\nexport function getUser(id?: string): void {}',
			filename,
			name: 'an implementation behind a documented overload',
		},
		{
			code: 'function getUser() {}\nclass User {}',
			filename,
			name: 'a function and a class that are not exported',
		},
		{
			code: "export const NAME = 'a';\nexport const config = { get() {} };",
			filename,
			name: 'exported values that are not functions or classes',
		},
		{
			code: 'export interface User {}\nexport type Id = string;',
			filename,
			name: 'exported types',
		},
		{
			code: "export { getUser } from './user.ts';",
			filename,
			name: 'a re-export',
		},
		{
			code: 'export default defineConfig({});',
			filename,
			name: 'a default-exported call',
		},
		{
			code: 'export let handler;',
			filename,
			name: 'an exported variable with no initializer',
		},
		...['src/draft.ts', 'src/log.ts', 'internal/user.ts'].map((path) => ({
			code: 'export function getUser() {}',
			filename: resolveFixture(path),
			name: `a function of ${path}, which no entry point exports`,
		})),
	],
});
