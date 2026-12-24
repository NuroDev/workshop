import { requireTodoOwner } from '#/oxlint/rules/require-todo-owner.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('require-todo-owner', requireTodoOwner, {
	invalid: [
		{
			code: dedent /* javascript */ `
				// TODO: Remove this.
				const a = 1;
			`,
			errors: [
				{
					messageId: 'requireTodoOwner',
				},
			],
			filename: 'todo.ts',
			name: 'a line comment with no owner',
		},
		{
			code: dedent /* javascript */ `
				/* TODO remove this */
				const a = 1;
			`,
			errors: 1,
			filename: 'todo.ts',
			name: 'a block comment with no owner',
		},
		{
			code: dedent /* javascript */ `
				/**
				 * Gets a user.
				 *
				 * TODO: Cache the user.
				 */
				function getUser() {}
			`,
			errors: 1,
			filename: 'todo.ts',
			name: 'a line of a JSDoc comment with no owner',
		},
		{
			code: dedent /* javascript */ `
				// TODO(nurodev): Remove this.
				const a = 1;
			`,
			errors: 1,
			filename: 'todo.ts',
			name: 'an owner with no `@`',
		},
		{
			code: dedent /* javascript */ `
				// TODO(@nurodev):Remove this.
				const a = 1;
			`,
			errors: 1,
			filename: 'todo.ts',
			name: 'an owner with no space after it',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				// TODO(@nurodev): Remove this.
				const a = 1;
			`,
			filename: 'todo.ts',
			name: 'a line comment with an owner',
		},
		{
			code: dedent /* javascript */ `
				/**
				 * Gets a user.
				 *
				 * TODO(@nuro-dev) Cache the user.
				 */
				function getUser() {}
			`,
			filename: 'todo.ts',
			name: 'a JSDoc line with an owner and no colon',
		},
		{
			code: dedent /* javascript */ `
				// Lists every TODO in the file.
				const label = '// TODO: later';
			`,
			filename: 'todo.ts',
			name: 'a comment that mentions TODO, and a string that starts with one',
		},
		{
			code: dedent /* javascript */ `
				// TODOS are tracked elsewhere.
				const a = 1;
			`,
			filename: 'todo.ts',
			name: 'a longer word that starts with TODO',
		},
	],
});
