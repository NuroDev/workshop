import { it } from 'vite-plus/test';

import { noUnsupportedSql } from '#/oxlint/rules/cloudflare/no-unsupported-sql.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/cloudflare/no-unsupported-sql']).toBe('error');
});

ruleTester.run('cloudflare/no-unsupported-sql', noUnsupportedSql, {
	invalid: [
		...['BEGIN', 'COMMIT', 'END', 'RELEASE', 'ROLLBACK', 'SAVEPOINT'].map(
			(statement) => ({
				code: `this.ctx.storage.sql.exec('${statement} a');`,
				errors: [{ data: { statement }, messageId: 'noTransactionSql' }],
				name: `a transaction statement: ${statement}`,
			}),
		),
		...[
			'ATTACH',
			'CREATE TEMP',
			'CREATE TEMPORARY',
			'PRAGMA JOURNAL_MODE',
			'PRAGMA USER_VERSION',
			'VACUUM',
		].map((statement) => ({
			code: `sql.exec('${statement.toLowerCase()} ');`,
			errors: [{ data: { statement }, messageId: 'noUnsupportedSql' }],
			name: `a statement that storage does not support: ${statement}`,
		})),
		{
			code: 'this.ctx.storage.sql.exec(`\n\tDELETE FROM users;\n\tPRAGMA  user_version = ${version};\n`);',
			errors: [
				{
					data: { statement: 'PRAGMA USER_VERSION' },
					messageId: 'noUnsupportedSql',
				},
			],
			name: 'a later statement of a template literal',
		},
	],
	valid: [
		{
			code: "sql.exec('SELECT begin FROM events'); sql.exec('PRAGMA foreign_keys = ON'); sql.exec('CREATE TABLE temp_users (id)'); sql.exec('SELECT CASE WHEN 1 THEN 2 END');",
			name: 'statements that storage supports',
		},
		{
			code: 'sql.exec(`CREATE TRIGGER log AFTER INSERT ON users BEGIN DELETE FROM log; END;`);',
			name: 'the body of a trigger',
		},
		{
			code: "sql.exec(QUERY); sql.exec(1); sql.exec(); sql.prepare('BEGIN'); db.exec('BEGIN'); exec('BEGIN');",
			name: 'text that the file does not show, and another database',
		},
	],
});
