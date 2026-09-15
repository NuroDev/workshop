import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { user } from './auth';

export const twoFactor = sqliteTable('two_factor', {
	backupCodes: text('backup_codes').notNull(),
	failedVerificationCount: integer('failed_verification_count').default(0),
	id: text('id').primaryKey(),
	lockedUntil: integer('locked_until', { mode: 'timestamp' }),
	secret: text('secret').notNull(),
	userId: text('user_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' }),
	verified: integer('verified', { mode: 'boolean' }).default(true),
});
