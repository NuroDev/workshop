import { it } from 'vite-plus/test';

import { verbFirstFunctionName } from '#/oxlint/rules/verb-first-function-name.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/verb-first-function-name']).toBe('error');
});

ruleTester.run('verb-first-function-name', verbFirstFunctionName, {
	invalid: [
		{
			code: 'function userById(id) {}',
			errors: [
				{
					data: { name: 'userById', word: 'user' },
					messageId: 'verbFirstFunctionName',
				},
			],
			filename: 'user.ts',
			name: 'a function declaration',
		},
		{
			code: 'export async function userById(id) {}',
			errors: 1,
			filename: 'user.ts',
			name: 'an exported async function declaration',
		},
		{
			code: 'const userById = (id) => {};',
			errors: 1,
			filename: 'user.ts',
			name: 'an arrow function',
		},
		{
			code: 'const userById = function (id) {};',
			errors: 1,
			filename: 'user.ts',
			name: 'a function expression',
		},
		{
			code: 'function getUser() { function innerHelper() {} }',
			errors: 1,
			filename: 'user.ts',
			name: 'a nested function declaration',
		},
	],
	valid: [
		{
			code: 'function getUserById(id) {}',
			filename: 'user.ts',
			name: 'a function declaration that starts with a verb',
		},
		{
			code: 'const isActive = (user) => user.active;',
			filename: 'user.ts',
			name: 'an arrow function that starts with a verb',
		},
		{
			code: 'function dev() {}\nconst typegen = () => {};',
			filename: 'tasks.ts',
			name: 'single-word names',
		},
		{
			code: 'function UserCard() {}\nconst UserList = () => {};',
			filename: 'user-card.tsx',
			name: 'PascalCase names',
		},
		{
			code: 'const userCount = 1;\nconst userName = getName();',
			filename: 'user.ts',
			name: 'variables that are not functions',
		},
		{
			code: 'const object = { userById: () => {} };',
			filename: 'user.ts',
			name: 'an object property',
		},
		{
			code: 'class User { nameOf() {} }',
			filename: 'user.ts',
			name: 'a class method',
		},
		{
			code: 'export default function () {}',
			filename: 'user.ts',
			name: 'an anonymous default export',
		},
	],
});
