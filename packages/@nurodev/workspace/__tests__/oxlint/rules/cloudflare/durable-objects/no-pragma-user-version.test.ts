import { noPragmaUserVersion } from '#/oxlint/rules/cloudflare/durable-objects/no-pragma-user-version.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('cloudflare/durable-objects/no-pragma-user-version', noPragmaUserVersion, {
	invalid: [
		{
			code: dedent /* javascript */ `
				const [{ user_version }] = this.ctx.storage.sql.exec('PRAGMA user_version').toArray();
			`,
			errors: [
				{
					messageId: 'noPragmaUserVersion',
				},
			],
			name: 'a read of the version',
		},
		{
			code: dedent /* javascript */ `
				this.ctx.storage.sql.exec(\`pragma user_version = \${version}\`);
			`,
			errors: [
				{
					messageId: 'noPragmaUserVersion',
				},
			],
			name: 'a write of the version in a template',
		},
		{
			code: dedent /* javascript */ `
				ctx.storage.sql.exec('PRAGMA  main.user_version');
			`,
			errors: [
				{
					messageId: 'noPragmaUserVersion',
				},
			],
			name: 'a schema name and extra space',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				this.ctx.storage.sql.exec('SELECT MAX(id) AS version FROM _sql_schema_migrations');
				this.ctx.storage.sql.exec(\`PRAGMA table_list\`);
			`,
			name: 'a migrations table, and another pragma',
		},
		{
			code: dedent /* javascript */ `
				const QUERY = 'PRAGMA user_version';
				this.ctx.storage.sql.exec(QUERY);
				this.ctx.sql.exec('PRAGMA user_version');
				log('PRAGMA user_version');
			`,
			name: 'text that `storage.sql.exec()` does not run as a literal',
		},
	],
});
