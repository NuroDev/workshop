import { integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

// ──────────────────────────────────────────
// Better Auth core tables
// ──────────────────────────────────────────

export const user = sqliteTable('user', {
	createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
	email: text('email').notNull().unique(),
	emailVerified: integer('email_verified', { mode: 'boolean' })
		.notNull()
		.default(false),
	id: text('id').primaryKey(),
	image: text('image'),
	name: text('name').notNull(),
	twoFactorEnabled: integer('two_factor_enabled', { mode: 'boolean' }).default(false),
	updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
});

export const session = sqliteTable('session', {
	createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
	expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
	id: text('id').primaryKey(),
	ipAddress: text('ip_address'),
	token: text('token').notNull().unique(),
	updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
	userAgent: text('user_agent'),
	userId: text('user_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' }),
});

export const account = sqliteTable('account', {
	accessToken: text('access_token'),
	accessTokenExpiresAt: integer('access_token_expires_at', { mode: 'timestamp' }),
	accountId: text('account_id').notNull(),
	createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
	id: text('id').primaryKey(),
	idToken: text('id_token'),
	password: text('password'),
	providerId: text('provider_id').notNull(),
	refreshToken: text('refresh_token'),
	refreshTokenExpiresAt: integer('refresh_token_expires_at', { mode: 'timestamp' }),
	scope: text('scope'),
	updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
	userId: text('user_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' }),
});

export const verification = sqliteTable('verification', {
	createdAt: integer('created_at', { mode: 'timestamp' }),
	expiresAt: integer('expires_at', { mode: 'timestamp' }).notNull(),
	id: text('id').primaryKey(),
	identifier: text('identifier').notNull(),
	updatedAt: integer('updated_at', { mode: 'timestamp' }),
	value: text('value').notNull(),
});

// ──────────────────────────────────────────
// Passkey table
// ──────────────────────────────────────────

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

// ──────────────────────────────────────────
// Two-factor authentication table
// ──────────────────────────────────────────

export const twoFactor = sqliteTable('two_factor', {
	backupCodes: text('backup_codes').notNull(),
	id: text('id').primaryKey(),
	secret: text('secret').notNull(),
	userId: text('user_id')
		.notNull()
		.references(() => user.id, { onDelete: 'cascade' }),
	verified: integer('verified', { mode: 'boolean' }).default(true),
});

// ──────────────────────────────────────────
// Custom tables
// ──────────────────────────────────────────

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
