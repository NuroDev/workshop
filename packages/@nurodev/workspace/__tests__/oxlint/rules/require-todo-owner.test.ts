import { requireTodoOwner } from '#/oxlint/rules/require-todo-owner.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('require-todo-owner', requireTodoOwner, {
	invalid: [
		{
			code: '// TODO: Remove this.\nconst a = 1;',
			errors: [{ messageId: 'requireTodoOwner' }],
			filename: 'todo.ts',
			name: 'a line comment with no owner',
		},
		{
			code: /* javascript */ `/* TODO remove this */\nconst a = 1;`,
			errors: 1,
			filename: 'todo.ts',
			name: 'a block comment with no owner',
		},
		{
			code: /* javascript */ `/**\n * Gets a user.\n *\n * TODO: Cache the user.\n */\nfunction getUser() {}`,
			errors: 1,
			filename: 'todo.ts',
			name: 'a line of a JSDoc comment with no owner',
		},
		{
			code: '// TODO(nurodev): Remove this.\nconst a = 1;',
			errors: 1,
			filename: 'todo.ts',
			name: 'an owner with no `@`',
		},
		{
			code: '// TODO(@nurodev):Remove this.\nconst a = 1;',
			errors: 1,
			filename: 'todo.ts',
			name: 'an owner with no space after it',
		},
	],
	valid: [
		{
			code: '// TODO(@nurodev): Remove this.\nconst a = 1;',
			filename: 'todo.ts',
			name: 'a line comment with an owner',
		},
		{
			code: /* javascript */ `/**\n * Gets a user.\n *\n * TODO(@nuro-dev) Cache the user.\n */\nfunction getUser() {}`,
			filename: 'todo.ts',
			name: 'a JSDoc line with an owner and no colon',
		},
		{
			code: "// Lists every TODO in the file.\nconst label = '// TODO: later';",
			filename: 'todo.ts',
			name: 'a comment that mentions TODO, and a string that starts with one',
		},
		{
			code: '// TODOS are tracked elsewhere.\nconst a = 1;',
			filename: 'todo.ts',
			name: 'a longer word that starts with TODO',
		},
	],
});
