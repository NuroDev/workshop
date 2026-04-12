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
	isAdmin: integer('is_admin', { mode: 'boolean' }).notNull().default(false),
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
// User settings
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

// ──────────────────────────────────────────
// PDS Instance
// ──────────────────────────────────────────

export const DATA_LOCATIONS = [
	'auto',
	'eu',
	'wnam',
	'enam',
	'sam',
	'weur',
	'eeur',
	'apac',
	'oc',
	'afr',
	'me',
] as const;

export const PDS_STATUSES = [
	'provisioning',
	'active',
	'suspended',
	'deactivated',
	'error',
] as const;

export const PDS_TIERS = ['free', 'pro'] as const;

export const pdsInstance = sqliteTable(
	'pds_instance',
	{
		createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
		dataLocation: text('data_location', { enum: DATA_LOCATIONS })
			.notNull()
			.default('auto'),
		did: text('did').notNull().unique(),
		dispatchScriptName: text('dispatch_script_name').notNull().unique(),
		handle: text('handle').notNull(),
		id: text('id').primaryKey(),
		pdsHostname: text('pds_hostname').notNull().unique(),
		provisioningError: text('provisioning_error'),
		r2BucketName: text('r2_bucket_name').notNull().unique(),
		signingKeyPublic: text('signing_key_public').notNull(),
		status: text('status', { enum: PDS_STATUSES }).notNull().default('provisioning'),
		tier: text('tier', { enum: PDS_TIERS }).notNull().default('free'),
		updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
	},
	(table) => [uniqueIndex('pds_instance_user_id_idx').on(table.userId)],
);

// ──────────────────────────────────────────
// PDS Custom Domains
// ──────────────────────────────────────────

export const DOMAIN_TYPES = ['subdomain', 'custom'] as const;

export const VERIFICATION_STATUSES = ['pending', 'verified', 'failed'] as const;

export const HOSTNAME_STATUSES = ['pending', 'active', 'error'] as const;

export const pdsDomain = sqliteTable('pds_domain', {
	createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
	domain: text('domain').notNull().unique(),
	hostnameId: text('hostname_id'),
	hostnameStatus: text('hostname_status', { enum: HOSTNAME_STATUSES })
		.notNull()
		.default('pending'),
	id: text('id').primaryKey(),
	isPrimary: integer('is_primary', { mode: 'boolean' }).notNull().default(false),
	pdsInstanceId: text('pds_instance_id')
		.notNull()
		.references(() => pdsInstance.id, { onDelete: 'cascade' }),
	type: text('type', { enum: DOMAIN_TYPES }).notNull(),
	updatedAt: integer('updated_at', { mode: 'timestamp' }).notNull(),
	verificationStatus: text('verification_status', {
		enum: VERIFICATION_STATUSES,
	})
		.notNull()
		.default('pending'),
	verificationToken: text('verification_token'),
	verifiedAt: integer('verified_at', { mode: 'timestamp' }),
});

// ──────────────────────────────────────────
// Blob Usage Tracking
// ──────────────────────────────────────────

export const blobUsage = sqliteTable(
	'blob_usage',
	{
		createdAt: integer('created_at', { mode: 'timestamp' }).notNull(),
		date: text('date').notNull(),
		id: text('id').primaryKey(),
		objectCount: integer('object_count').notNull().default(0),
		pdsInstanceId: text('pds_instance_id')
			.notNull()
			.references(() => pdsInstance.id, { onDelete: 'cascade' }),
		storageBytesUsed: integer('storage_bytes_used').notNull().default(0),
	},
	(table) => [
		uniqueIndex('blob_usage_instance_date_idx').on(table.pdsInstanceId, table.date),
	],
);
