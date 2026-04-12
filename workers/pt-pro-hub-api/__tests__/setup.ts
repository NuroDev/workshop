import { env } from 'cloudflare:test';
import { beforeAll } from 'vitest';

// Apply control plane schema via raw SQL
// This runs before all tests to set up the D1 database
beforeAll(async () => {
	const statements = [
		`CREATE TABLE IF NOT EXISTS tenants (
			id TEXT PRIMARY KEY,
			name TEXT NOT NULL,
			slug TEXT NOT NULL UNIQUE,
			owner_email TEXT NOT NULL,
			d1_database_id TEXT NOT NULL,
			d1_database_name TEXT NOT NULL,
			r2_bucket_name TEXT NOT NULL,
			status TEXT NOT NULL DEFAULT 'provisioning',
			plan TEXT NOT NULL DEFAULT 'trial',
			stripe_customer_id TEXT,
			stripe_subscription_id TEXT,
			trial_ends_at INTEGER,
			custom_domain TEXT,
			created_at INTEGER NOT NULL,
			updated_at INTEGER NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS custom_domains (
			id TEXT PRIMARY KEY,
			tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
			hostname TEXT NOT NULL UNIQUE,
			cf_custom_hostname_id TEXT,
			status TEXT NOT NULL DEFAULT 'pending',
			created_at INTEGER NOT NULL,
			updated_at INTEGER NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS clients (
			id TEXT PRIMARY KEY,
			user_id TEXT,
			trainer_id TEXT NOT NULL,
			first_name TEXT NOT NULL,
			last_name TEXT NOT NULL,
			email TEXT,
			phone TEXT,
			date_of_birth TEXT,
			gender TEXT,
			notes TEXT,
			status TEXT NOT NULL DEFAULT 'active',
			avatar_url TEXT,
			emergency_contact_name TEXT,
			emergency_contact_phone TEXT,
			created_at INTEGER NOT NULL,
			updated_at INTEGER NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS tenant_settings (
			id TEXT PRIMARY KEY,
			brand_name TEXT,
			logo_url TEXT,
			primary_color TEXT,
			secondary_color TEXT,
			timezone TEXT NOT NULL DEFAULT 'Europe/London',
			currency TEXT NOT NULL DEFAULT 'gbp',
			session_duration INTEGER NOT NULL DEFAULT 60,
			cancellation_policy TEXT,
			google_calendar_refresh_token TEXT,
			google_calendar_id TEXT,
			stripe_account_id TEXT,
			created_at INTEGER NOT NULL,
			updated_at INTEGER NOT NULL
		)`,
	];

	for (const sql of statements) {
		await env.CONTROL_PLANE_DB.prepare(sql).run();
	}
});
