import { env } from 'cloudflare:test';
import { beforeAll } from 'vitest';

// Apply all schemas via raw SQL
// This runs before all tests to set up the D1 database
beforeAll(async () => {
	const statements = [
		// Control plane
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
		// Tenant tables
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
		`CREATE TABLE IF NOT EXISTS exercises (
			id TEXT PRIMARY KEY,
			name TEXT NOT NULL,
			description TEXT,
			instructions TEXT,
			category TEXT NOT NULL,
			primary_muscle_group TEXT,
			secondary_muscle_groups TEXT,
			equipment TEXT,
			difficulty TEXT,
			video_url TEXT,
			video_type TEXT,
			thumbnail_url TEXT,
			is_global INTEGER NOT NULL DEFAULT 0,
			created_by TEXT,
			created_at INTEGER NOT NULL,
			updated_at INTEGER NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS workouts (
			id TEXT PRIMARY KEY,
			name TEXT NOT NULL,
			description TEXT,
			type TEXT,
			estimated_duration INTEGER,
			difficulty TEXT,
			is_template INTEGER NOT NULL DEFAULT 0,
			created_by TEXT,
			created_at INTEGER NOT NULL,
			updated_at INTEGER NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS workout_sections (
			id TEXT PRIMARY KEY,
			workout_id TEXT NOT NULL REFERENCES workouts(id) ON DELETE CASCADE,
			name TEXT NOT NULL,
			type TEXT NOT NULL DEFAULT 'normal',
			sort_order INTEGER NOT NULL,
			rounds INTEGER DEFAULT 1,
			rest_between_rounds INTEGER
		)`,
		`CREATE TABLE IF NOT EXISTS workout_exercises (
			id TEXT PRIMARY KEY,
			section_id TEXT NOT NULL REFERENCES workout_sections(id) ON DELETE CASCADE,
			exercise_id TEXT NOT NULL,
			sort_order INTEGER NOT NULL,
			sets INTEGER,
			reps TEXT,
			weight TEXT,
			duration INTEGER,
			rest_after INTEGER,
			rpe INTEGER,
			tempo TEXT,
			notes TEXT
		)`,
		`CREATE TABLE IF NOT EXISTS sessions (
			id TEXT PRIMARY KEY,
			client_id TEXT NOT NULL,
			trainer_id TEXT NOT NULL,
			workout_id TEXT,
			title TEXT NOT NULL,
			type TEXT NOT NULL DEFAULT 'one_on_one',
			status TEXT NOT NULL DEFAULT 'scheduled',
			scheduled_at INTEGER NOT NULL,
			duration INTEGER NOT NULL,
			location TEXT,
			google_calendar_event_id TEXT,
			notes TEXT,
			trainer_notes TEXT,
			cancellation_reason TEXT,
			created_at INTEGER NOT NULL,
			updated_at INTEGER NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS session_attendees (
			id TEXT PRIMARY KEY,
			session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
			client_id TEXT NOT NULL,
			status TEXT NOT NULL DEFAULT 'invited'
		)`,
	];

	for (const sql of statements) {
		await env.CONTROL_PLANE_DB.prepare(sql).run();
	}
});
