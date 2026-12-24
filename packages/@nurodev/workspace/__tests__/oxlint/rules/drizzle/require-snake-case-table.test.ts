import { requireSnakeCaseTable } from '#/oxlint/rules/drizzle/require-snake-case-table.ts';
import { dedent } from '#/testing/dedent.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';

ruleTester.run('drizzle/require-snake-case-table', requireSnakeCaseTable, {
	invalid: [
		{
			code: dedent /* javascript */ `
				export const sessions = sqliteTable('userSessions', { id: text() });
				export const accounts = pgTable('Accounts', { id: text() });
				export const tokens = mysqlTable('api-tokens', { id: text() });
				export const logs = sqliteTable('_logs', { id: text() });
			`,
			errors: [
				{
					data: {
						name: 'userSessions',
					},
					messageId: 'requireSnakeCase',
				},
				{
					data: {
						name: 'Accounts',
					},
					messageId: 'requireSnakeCase',
				},
				{
					data: {
						name: 'api-tokens',
					},
					messageId: 'requireSnakeCase',
				},
				{
					data: {
						name: '_logs',
					},
					messageId: 'requireSnakeCase',
				},
			],
			name: 'names that are not snake_case',
		},
		{
			code: dedent /* javascript */ `
				export const user = sqliteTable('user', { id: text() });
				export const session = pgTable.withRLS('user_session', { id: text() });
			`,
			errors: [
				{
					data: {
						name: 'user',
					},
					messageId: 'requirePlural',
				},
				{
					data: {
						name: 'user_session',
					},
					messageId: 'requirePlural',
				},
			],
			name: 'singular names',
		},
	],
	valid: [
		{
			code: dedent /* javascript */ `
				export const users = sqliteTable('users', { id: text() });
				export const sessions = pgTable.withRLS('user_sessions', { id: text() });
				export const keys = mysqlTable('api_keys_v2s', { id: text() });
			`,
			name: 'plural snake_case names',
		},
		{
			code: dedent /* javascript */ `
				export const users = sqliteTable(TABLE_NAME, { id: text() });
				export const posts = sqliteTable(\`posts\`, { id: text() });
				export const empty = sqliteTable();
				export const people = schema.table('Person', { id: text() });
				export const prefixed = createTable('Person', { id: text() });
				export const rls = pgTable.enableRLS('Person');
				export const other = db[method]('Person');
				export const nested = tables.pgTable.withRLS('Person');
			`,
			name: 'names that are not literals, and other functions',
		},
	],
});
