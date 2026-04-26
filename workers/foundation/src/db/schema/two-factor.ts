import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { user } from './auth';

export const twoFactor = sqliteTable('two_factor', {
	backupCodes: text('backup_codes').notNull(),
	id: text('id').primaryKey(),
	secret: text('secret').notNull(),
	userId: text('user_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' }),
	verified: integer('verified', { mode: 'boolean' }).default(true),
});
