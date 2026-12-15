import { it } from 'vite-plus/test';

import { noInterpolatedSql } from '#/oxlint/rules/no-interpolated-sql.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/no-interpolated-sql']).toBe('error');
});

ruleTester.run('no-interpolated-sql', noInterpolatedSql, {
	invalid: [
		{
			code: 'const user = env.DB.prepare(`SELECT * FROM users WHERE id = ${id}`);',
			errors: [{ data: { method: 'prepare' }, messageId: 'noInterpolatedSql' }],
			filename: 'user.ts',
			name: 'a prepared statement with an interpolated value',
		},
		{
			code: "const user = env.DB.prepare('SELECT * FROM users WHERE id = ' + id);",
			errors: 1,
			filename: 'user.ts',
			name: 'a prepared statement with a concatenated value',
		},
		{
			code: 'this.ctx.storage.sql.exec(`DELETE FROM users WHERE id = ${id}`);',
			errors: [{ data: { method: 'exec' }, messageId: 'noInterpolatedSql' }],
			filename: 'user.ts',
			name: 'an executed statement of a Durable Object',
		},
		{
			code: 'const order = sql.raw(`ORDER BY ${column}`);',
			errors: 1,
			filename: 'user.ts',
			name: 'raw SQL of a query builder',
		},
		{
			code: 'await db.unsafe(`SELECT * FROM ${table}`);',
			errors: 1,
			filename: 'user.ts',
			name: 'unsafe SQL of a client',
		},
		{
			code: "env.DB.prepare('SELECT * FROM users ' + 'WHERE id = ' + id + ' LIMIT 1'); env.DB.prepare('SELECT * ' + `FROM users WHERE id = ${id}`);",
			errors: 2,
			filename: 'user.ts',
			name: 'a value among concatenated strings',
		},
	],
	valid: [
		{
			code: "const user = env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id);",
			filename: 'user.ts',
			name: 'a prepared statement with a bound value',
		},
		{
			code: 'const users = env.DB.prepare(`SELECT *\n FROM users`);',
			filename: 'user.ts',
			name: 'a template literal without values',
		},
		{
			code: "const users = env.DB.prepare('SELECT id ' + 'FROM users ' + `WHERE id = ?`);",
			filename: 'user.ts',
			name: 'a concatenation of fixed strings',
		},
		{
			code: 'this.ctx.storage.sql.exec(SELECT_USER, id);',
			filename: 'user.ts',
			name: 'a statement that a constant holds',
		},
		{
			code: 'const match = PATTERN.exec(`${prefix}${name}`); const text = String.raw`${name}`;',
			filename: 'user.ts',
			name: 'the `exec` of a regular expression and a tagged template',
		},
		{
			code: 'const statement = db[method](`SELECT ${column}`); const done = prepare(`SELECT ${column}`);',
			filename: 'user.ts',
			name: 'a computed method and a plain function',
		},
	],
});
