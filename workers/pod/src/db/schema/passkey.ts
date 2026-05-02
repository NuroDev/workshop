import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { user } from './auth';

export const passkey = sqliteTable('passkey', {
	aaguid: text('aaguid'),
	backedUp: integer('backed_up', { mode: 'boolean' }).notNull().default(false),
	counter: integer('counter').notNull().default(0),
	createdAt: integer('created_at', { mode: 'timestamp' }),
	credentialID: text('credential_id').notNull().unique(),
	deviceType: text('device_type').notNull(),
	id: text('id').primaryKey(),
	name: text('name'),
	publicKey: text('public_key').notNull(),
	transports: text('transports'),
	userId: text('user_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' }),
});
