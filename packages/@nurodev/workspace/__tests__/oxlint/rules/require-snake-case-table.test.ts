import { it } from 'vite-plus/test';

import { requireSnakeCaseTable } from '#/oxlint/rules/require-snake-case-table.ts';
import { ruleTester } from '#/tests/oxlint/rule-tester.ts';
import { oxlint } from '#/vite-plus/index.ts';

it('is an error in the shared preset', ({ expect }) => {
	expect(oxlint.rules['nurodev/require-snake-case-table']).toBe('error');
});

ruleTester.run('require-snake-case-table', requireSnakeCaseTable, {
	invalid: [
		...['person', 'userData', 'People', 'people_group'].map((name) => ({
			code: `const table = sqliteTable('${name}', {});`,
			errors: [{ data: { name }, messageId: 'requireSnakeCaseTable' }],
			filename: 'schema.ts',
			name: `${name}, beside the irregular plurals`,
		})),
		{
			code: "const userProfiles = sqliteTable('userProfiles', { id: integer().primaryKey() });",
			errors: [
				{ data: { name: 'userProfiles' }, messageId: 'requireSnakeCaseTable' },
			],
			filename: 'tables.ts',
			name: 'a camelCase table',
		},
		{
			code: "const users = pgTable('user', { id: serial().primaryKey() });",
			errors: [{ data: { name: 'user' }, messageId: 'requireSnakeCaseTable' }],
			filename: 'tables.ts',
			name: 'a singular table',
		},
		{
			code: "const users = mysqlTable('Users', { id: int().primaryKey() });",
			errors: 1,
			filename: 'tables.ts',
			name: 'a capitalized table',
		},
		{
			code: "const profiles = sqliteTable('user-profiles', { id: integer().primaryKey() });",
			errors: 1,
			filename: 'tables.ts',
			name: 'a kebab-case table',
		},
	],
	valid: [
		...['people', 'user_data', 'order_metadata', 'children'].map((name) => ({
			code: `const table = sqliteTable('${name}', {});`,
			filename: 'schema.ts',
			name: `${name}, a plural that does not end in \`s\``,
		})),
		{
			code: "const users = sqliteTable('users', { id: integer().primaryKey() }); const profiles = pgTable('user_profiles', { id: serial().primaryKey() });",
			filename: 'tables.ts',
			name: 'plural snake_case tables',
		},
		{
			code: 'const users = sqliteTable(USERS_TABLE, { id: integer().primaryKey() });',
			filename: 'tables.ts',
			name: 'a table that a constant names',
		},
		{
			code: "const rows = table('userProfile'); const other = schema.sqliteTable('userProfile');",
			filename: 'tables.ts',
			name: 'a call that is not a Drizzle table builder',
		},
	],
});
