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
			code: 'for (const user of users) { if (user.active) { notify(user); count(); } }',
			errors: [{ data: { exit: 'continue' }, messageId: 'preferEarlyReturn' }],
			filename: 'users.ts',
			name: 'a `for...of` body wrapped in an `if`',
			output: 'for (const user of users) { if (!user.active) {\ncontinue;\n}\n\nnotify(user); count(); }',
		},
		{
			code: 'for (const user of users) { log(user); if (user.active) { notify(user); count(); } }',
			errors: 1,
			filename: 'users.ts',
			name: 'an `if` that wraps the rest of a loop body',
			output: 'for (const user of users) { log(user); if (!user.active) {\ncontinue;\n}\n\nnotify(user); count(); }',
		},
		{
			code: 'for (let i = 0; i < 3; i++) { if (i) { log(i); count(); } }',
			errors: 1,
			filename: 'loop.ts',
			name: 'a `for` body',
			output: 'for (let i = 0; i < 3; i++) { if (!i) {\ncontinue;\n}\n\nlog(i); count(); }',
		},
		{
			code: 'for (const key in object) { if (key) { log(key); count(); } }',
			errors: 1,
			filename: 'loop.ts',
			name: 'a `for...in` body',
			output: 'for (const key in object) { if (!key) {\ncontinue;\n}\n\nlog(key); count(); }',
		},
		{
			code: 'while (next()) { if (ready) { run(); count(); } }',
			errors: 1,
			filename: 'loop.ts',
			name: 'a `while` body',
			output: 'while (next()) { if (!ready) {\ncontinue;\n}\n\nrun(); count(); }',
		},
		{
			code: 'do { if (ready) { run(); count(); } } while (next());',
			errors: 1,
			filename: 'loop.ts',
			name: 'a `do...while` body',
			output: 'do { if (!ready) {\ncontinue;\n}\n\nrun(); count(); } while (next());',
		},
		{
			code: 'function save(user) { if (user) { store(user); count(); } }',
			errors: [{ data: { exit: 'return' }, messageId: 'preferEarlyReturn' }],
			filename: 'save.ts',
			name: 'a function declaration body',
			output: 'function save(user) { if (!user) {\nreturn;\n}\n\nstore(user); count(); }',
		},
		{
			code: 'const save = (user) => { validate(user); if (user) { store(user); count(); } };',
			errors: 1,
			filename: 'save.ts',
			name: 'an arrow function body',
			output: 'const save = (user) => { validate(user); if (!user) {\nreturn;\n}\n\nstore(user); count(); };',
		},
		{
			code: 'const save = function (user) { if (user) for (const id of user.ids) { remove(id); } };',
			errors: 1,
			filename: 'save.ts',
			name: 'a function expression with a braceless `if`',
			output: 'const save = function (user) { if (!user) {\nreturn;\n}\n\nfor (const id of user.ids) { remove(id); } };',
		},
		{
			code: "function save(user) { if (user.role === 'admin') { store(user); count(); } }",
			errors: 1,
			filename: 'save.ts',
			name: 'an equality test, which flips its operator',
			output: "function save(user) { if (user.role !== 'admin') {\nreturn;\n}\n\nstore(user); count(); }",
		},
		{
			code: 'function save(user) { if (!user.banned) { store(user); count(); } }',
			errors: 1,
			filename: 'save.ts',
			name: 'a negated test, which loses its `!`',
			output: 'function save(user) { if (user.banned) {\nreturn;\n}\n\nstore(user); count(); }',
		},
		{
			code: 'function save(user) { if (user && user.age > 17) { /* adults */ const id = store(user); log(id); } }',
			errors: 1,
			filename: 'save.ts',
			name: 'a compound test, a comment and a declaration',
			output: 'function save(user) { if (!(user && user.age > 17)) {\nreturn;\n}\n\n/* adults */ const id = store(user); log(id); }',
		},
		{
			code: 'function save(user, id) { if (user) { const id = store(user); log(id); } }',
			errors: 1,
			filename: 'save.ts',
			name: 'a declaration that would collide with a parameter, which has no fix',
			output: null,
		},
		{
			code: 'const id = 1; function save(user) { if (user) { const id = store(user); log(id); } }',
			errors: 1,
			filename: 'save.ts',
			name: 'a declaration that would shadow an outer name, which has no fix',
			output: null,
		},
		{
			code: 'function save(user) { if (user) {} }',
			errors: 1,
			filename: 'save.ts',
			name: 'an empty branch, which has no fix',
			output: null,
		},
		{
			code: 'function save(users) { if (users) { for (const user of users) { store(user); } } }',
			errors: 1,
			filename: 'save.ts',
			name: 'a branch that holds only a loop',
			output: 'function save(users) { if (!users) {\nreturn;\n}\n\nfor (const user of users) { store(user); } }',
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
		{
			code: 'async function save(user) { validate(user); if (user.isActive) { await notify(user); } }',
			filename: 'save.ts',
			name: 'a trailing `if` around one call',
		},
		{
			code: 'for (const user of users) { if (user.isActive) count += 1; }',
			filename: 'users.ts',
			name: 'a trailing `if` around one assignment, without braces',
		},
	],
});
