import { relations } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { user } from './users';

export const NOTIFICATION_TYPES = [
	'check_in_due',
	'habit_reminder',
	'message_received',
	'payment_received',
	'session_booked',
	'session_cancelled',
	'session_reminder',
	'session_updated',
] as const;

export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const notifications = sqliteTable('notifications', {
	body: text('body'),
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	id: text('id').primaryKey(),
	readAt: integer('read_at', { mode: 'timestamp' }),
	referenceId: text('reference_id'),
	title: text('title').notNull(),
	type: text('type', { enum: NOTIFICATION_TYPES }).notNull(),
	userId: text('user_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' }),
});

export const notificationsRelations = relations(notifications, ({ one }) => ({
	user: one(user, {
		fields: [notifications.userId],
		references: [user.id],
	}),
}));
