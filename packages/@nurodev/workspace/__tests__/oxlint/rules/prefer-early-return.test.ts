import { it } from 'vite-plus/test';

import { preferEarlyReturn } from '#/oxlint/rules/prefer-early-return.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/prefer-early-return']).toBe('error');
});

ruleTester.run('prefer-early-return', preferEarlyReturn, {
	invalid: [
		{
			code: 'for (const user of users) { if (user.active) { notify(user); } }',
			errors: [{ data: { exit: 'continue' }, messageId: 'preferEarlyReturn' }],
			filename: 'users.ts',
			name: 'a `for...of` body wrapped in an `if`',
		},
		{
			code: 'for (const user of users) { log(user); if (user.active) { notify(user); } }',
			errors: 1,
			filename: 'users.ts',
			name: 'an `if` that wraps the rest of a loop body',
		},
		{
			code: 'for (let i = 0; i < 3; i++) { if (i) { log(i); } }',
			errors: 1,
			filename: 'loop.ts',
			name: 'a `for` body',
		},
		{
			code: 'for (const key in object) { if (key) { log(key); } }',
			errors: 1,
			filename: 'loop.ts',
			name: 'a `for...in` body',
		},
		{
			code: 'while (next()) { if (ready) { run(); } }',
			errors: 1,
			filename: 'loop.ts',
			name: 'a `while` body',
		},
		{
			code: 'do { if (ready) { run(); } } while (next());',
			errors: 1,
			filename: 'loop.ts',
			name: 'a `do...while` body',
		},
		{
			code: 'function save(user) { if (user) { store(user); } }',
			errors: [{ data: { exit: 'return' }, messageId: 'preferEarlyReturn' }],
			filename: 'save.ts',
			name: 'a function declaration body',
		},
		{
			code: 'const save = (user) => { validate(user); if (user) { store(user); } };',
			errors: 1,
			filename: 'save.ts',
			name: 'an arrow function body',
		},
		{
			code: 'const save = function (user) { if (user) store(user); };',
			errors: 1,
			filename: 'save.ts',
			name: 'a function expression with a braceless `if`',
		},
	],
	valid: [
		{
			code: 'for (const user of users) { if (!user.active) { continue; } notify(user); }',
			filename: 'users.ts',
			name: 'a loop that continues early',
		},
		{
			code: 'function save(user) { if (!user) { return; } store(user); }',
			filename: 'save.ts',
			name: 'a function that returns early',
		},
		{
			code: "function save(user) { store(user); if (!user.id) { throw new Error('no id'); } }",
			filename: 'save.ts',
			name: 'a trailing guard that throws',
		},
		{
			code: 'for (const user of users) { if (user.active) { found = user; break; } }',
			filename: 'users.ts',
			name: 'a trailing `if` that breaks',
		},
		{
			code: 'function save(user) { if (user) { store(user); } else { warn(); } }',
			filename: 'save.ts',
			name: 'an `if` with an `else`',
		},
		{
			code: 'function save(user) { if (user) { store(user); } log(user); }',
			filename: 'save.ts',
			name: 'an `if` followed by more code',
		},
		{
			code: 'const isActive = (user) => user.active;',
			filename: 'users.ts',
			name: 'an arrow function with an expression body',
		},
		{
			code: 'if (ready) { run(); }',
			filename: 'main.ts',
			name: 'a top-level `if`',
		},
	],
});
