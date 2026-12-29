import { noDirectDatabaseUrl } from '#/oxlint/rules/cloudflare/no-direct-database-url.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('cloudflare/no-direct-database-url', noDirectDatabaseUrl, {
	invalid: [
		{
			code: dedent /* javascript */ `
				const client = new Client({ connectionString: 'postgres://user:pass@db.example.com:5432/app' });
				const pool = createPool('postgresql://db.example.com/app');
				const mysql = createConnection("MYSQL://root@localhost/app");
				const built = \`postgres://\${user}:\${password}@\${host}/app\`;
			`,
			errors: [
				{
					messageId: 'noDirectDatabaseUrl',
				},
				{
					messageId: 'noDirectDatabaseUrl',
				},
				{
					messageId: 'noDirectDatabaseUrl',
				},
				{
					messageId: 'noDirectDatabaseUrl',
				},
			],
			name: 'connection strings in a literal and a template',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				const client = new Client({ connectionString: env.HYPERDRIVE.connectionString });
				const docs = 'See https://example.com/postgres://setup';
				const label = 'postgres';
				const scheme = \`\${protocol}://db.example.com\`;
				const port = 5432;
			`,
			name: 'a Hyperdrive binding and other text',
		},
	],
});
