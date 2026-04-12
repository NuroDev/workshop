import { relations } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { CONVERSATION_TYPES } from '../enums';
import { user } from './users';

export const conversations = sqliteTable('conversations', {
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	id: text('id').primaryKey(),
	name: text('name'),
	type: text('type', { enum: CONVERSATION_TYPES }).notNull(),
});

export const conversationParticipants = sqliteTable('conversation_participants', {
	conversationId: text('conversation_id')
		.notNull()
		.references(() => conversations.id, { onDelete: 'cascade' }),
	id: text('id').primaryKey(),
	joinedAt: integer('joined_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	userId: text('user_id')
		.notNull()
		.references(() => user.id),
});

export const messages = sqliteTable('messages', {
	content: text('content').notNull(),
	conversationId: text('conversation_id')
		.notNull()
		.references(() => conversations.id, { onDelete: 'cascade' }),
	id: text('id').primaryKey(),
	readAt: integer('read_at', { mode: 'timestamp' }),
	senderId: text('sender_id')
		.notNull()
		.references(() => user.id),
	sentAt: integer('sent_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
});

// ──────────────────────────────────────────
// Relations
// ──────────────────────────────────────────

export const conversationsRelations = relations(conversations, ({ many }) => ({
	messages: many(messages),
	participants: many(conversationParticipants),
}));

export const conversationParticipantsRelations = relations(
	conversationParticipants,
	({ one }) => ({
		conversation: one(conversations, {
			fields: [conversationParticipants.conversationId],
			references: [conversations.id],
		}),
		user: one(user, {
			fields: [conversationParticipants.userId],
			references: [user.id],
		}),
	}),
);

export const messagesRelations = relations(messages, ({ one }) => ({
	conversation: one(conversations, {
		fields: [messages.conversationId],
		references: [conversations.id],
	}),
	sender: one(user, {
		fields: [messages.senderId],
		references: [user.id],
	}),
}));
