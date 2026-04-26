import { integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

import { user } from './auth';

export const userSettings = sqliteTable(
	'user_settings',
	{
		accentColor: text('accent_color', {
			enum: ['blue', 'green', 'orange', 'pink', 'purple', 'red', 'teal'],
		})
			.notNull()
			.default('blue'),
		createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
		id: text('id').primaryKey(),
		theme: text('theme', { enum: ['system', 'light', 'dark'] })
			.notNull()
			.default('system'),
		updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
	},
	(table) => [uniqueIndex('user_settings_user_id_idx').on(table.userId)],
);
