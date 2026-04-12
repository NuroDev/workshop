import { relations } from 'drizzle-orm';
import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { CLIENT_STATUSES, GENDERS } from '../enums';
import { user } from './users';

export const clients = sqliteTable('clients', {
	avatarUrl: text('avatar_url'),
	createdAt: integer('created_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	dateOfBirth: text('date_of_birth'),
	email: text('email'),
	emergencyContactName: text('emergency_contact_name'),
	emergencyContactPhone: text('emergency_contact_phone'),
	firstName: text('first_name').notNull(),
	gender: text('gender', { enum: GENDERS }),
	id: text('id').primaryKey(),
	lastName: text('last_name').notNull(),
	notes: text('notes'),
	phone: text('phone'),
	status: text('status', { enum: CLIENT_STATUSES }).notNull().default('active'),
	trainerId: text('trainer_id')
		.notNull()
		.references(() => user.id),
	updatedAt: integer('updated_at', { mode: 'timestamp' })
		.notNull()
		.$defaultFn(() => new Date()),
	userId: text('user_id').references(() => user.id, { onDelete: 'set null' }),
});

export const clientsRelations = relations(clients, ({ one }) => ({
	trainer: one(user, {
		fields: [clients.trainerId],
		references: [user.id],
		relationName: 'trainer',
	}),
	user: one(user, {
		fields: [clients.userId],
		references: [user.id],
		relationName: 'clientUser',
	}),
}));
