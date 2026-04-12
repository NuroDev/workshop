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
		// Phase 3: Nutrition
		`CREATE TABLE IF NOT EXISTS macro_targets (
			id TEXT PRIMARY KEY,
			client_id TEXT NOT NULL,
			type TEXT NOT NULL DEFAULT 'training',
			calories INTEGER,
			protein INTEGER,
			carbs INTEGER,
			fat INTEGER,
			created_at INTEGER NOT NULL,
			updated_at INTEGER NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS daily_macro_logs (
			id TEXT PRIMARY KEY,
			client_id TEXT NOT NULL,
			date TEXT NOT NULL,
			calories INTEGER,
			protein INTEGER,
			carbs INTEGER,
			fat INTEGER,
			notes TEXT,
			created_at INTEGER NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS meal_plans (
			id TEXT PRIMARY KEY,
			client_id TEXT NOT NULL,
			name TEXT NOT NULL,
			description TEXT,
			target_calories INTEGER,
			target_protein INTEGER,
			target_carbs INTEGER,
			target_fat INTEGER,
			start_date TEXT,
			end_date TEXT,
			status TEXT NOT NULL DEFAULT 'draft',
			created_by TEXT,
			created_at INTEGER NOT NULL,
			updated_at INTEGER NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS meals (
			id TEXT PRIMARY KEY,
			meal_plan_id TEXT NOT NULL REFERENCES meal_plans(id) ON DELETE CASCADE,
			name TEXT NOT NULL,
			day_of_week INTEGER,
			sort_order INTEGER NOT NULL,
			notes TEXT
		)`,
		`CREATE TABLE IF NOT EXISTS meal_items (
			id TEXT PRIMARY KEY,
			meal_id TEXT NOT NULL REFERENCES meals(id) ON DELETE CASCADE,
			name TEXT NOT NULL,
			quantity TEXT,
			unit TEXT,
			calories INTEGER,
			protein INTEGER,
			carbs INTEGER,
			fat INTEGER,
			sort_order INTEGER NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS supplements (
			id TEXT PRIMARY KEY,
			client_id TEXT NOT NULL,
			name TEXT NOT NULL,
			dosage TEXT,
			frequency TEXT,
			reminder_time TEXT,
			notes TEXT,
			created_at INTEGER NOT NULL
		)`,
		// Phase 3: Progress
		`CREATE TABLE IF NOT EXISTS body_measurements (
			id TEXT PRIMARY KEY,
			client_id TEXT NOT NULL,
			measured_at INTEGER NOT NULL,
			weight INTEGER,
			body_fat_pct INTEGER,
			chest INTEGER,
			waist INTEGER,
			hips INTEGER,
			bicep_left INTEGER,
			bicep_right INTEGER,
			thigh_left INTEGER,
			thigh_right INTEGER,
			calf_left INTEGER,
			calf_right INTEGER,
			notes TEXT,
			created_at INTEGER NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS progress_photos (
			id TEXT PRIMARY KEY,
			client_id TEXT NOT NULL,
			photo_url TEXT NOT NULL,
			angle TEXT,
			taken_at INTEGER NOT NULL,
			created_at INTEGER NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS exercise_logs (
			id TEXT PRIMARY KEY,
			session_id TEXT,
			client_id TEXT NOT NULL,
			exercise_id TEXT NOT NULL,
			performed_at INTEGER NOT NULL,
			sets TEXT,
			notes TEXT,
			created_at INTEGER NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS personal_records (
			id TEXT PRIMARY KEY,
			client_id TEXT NOT NULL,
			exercise_id TEXT NOT NULL,
			exercise_log_id TEXT,
			type TEXT NOT NULL,
			weight INTEGER,
			reps INTEGER,
			achieved_at INTEGER NOT NULL,
			created_at INTEGER NOT NULL
		)`,
		// Phase 3: Habits
		`CREATE TABLE IF NOT EXISTS habits (
			id TEXT PRIMARY KEY,
			client_id TEXT NOT NULL,
			name TEXT NOT NULL,
			description TEXT,
			days_of_week TEXT,
			is_active INTEGER NOT NULL DEFAULT 1,
			created_at INTEGER NOT NULL,
			updated_at INTEGER NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS habit_logs (
			id TEXT PRIMARY KEY,
			habit_id TEXT NOT NULL REFERENCES habits(id) ON DELETE CASCADE,
			date TEXT NOT NULL,
			completed INTEGER NOT NULL DEFAULT 0
		)`,
		// Phase 4: Payments
		`CREATE TABLE IF NOT EXISTS payment_plans (
			id TEXT PRIMARY KEY,
			client_id TEXT NOT NULL,
			name TEXT NOT NULL,
			type TEXT NOT NULL,
			amount INTEGER NOT NULL,
			currency TEXT NOT NULL DEFAULT 'gbp',
			sessions_included INTEGER,
			sessions_remaining INTEGER,
			stripe_payment_intent_id TEXT,
			stripe_subscription_id TEXT,
			status TEXT NOT NULL DEFAULT 'active',
			starts_at INTEGER,
			ends_at INTEGER,
			created_at INTEGER NOT NULL,
			updated_at INTEGER NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS invoices (
			id TEXT PRIMARY KEY,
			client_id TEXT NOT NULL,
			payment_plan_id TEXT,
			amount INTEGER NOT NULL,
			currency TEXT NOT NULL DEFAULT 'gbp',
			status TEXT NOT NULL DEFAULT 'draft',
			stripe_invoice_id TEXT,
			due_at INTEGER,
			paid_at INTEGER,
			created_at INTEGER NOT NULL,
			updated_at INTEGER NOT NULL
		)`,
		// Phase 4: Messaging
		`CREATE TABLE IF NOT EXISTS conversations (
			id TEXT PRIMARY KEY,
			type TEXT NOT NULL,
			name TEXT,
			created_at INTEGER NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS conversation_participants (
			id TEXT PRIMARY KEY,
			conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
			user_id TEXT NOT NULL,
			joined_at INTEGER NOT NULL
		)`,
		`CREATE TABLE IF NOT EXISTS messages (
			id TEXT PRIMARY KEY,
			conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
			sender_id TEXT NOT NULL,
			content TEXT NOT NULL,
			sent_at INTEGER NOT NULL,
			read_at INTEGER
		)`,
		// Phase F: Notifications
		`CREATE TABLE IF NOT EXISTS notifications (
			id TEXT PRIMARY KEY,
			user_id TEXT NOT NULL,
			type TEXT NOT NULL,
			title TEXT NOT NULL,
			body TEXT,
			reference_id TEXT,
			read_at INTEGER,
			created_at INTEGER NOT NULL
		)`,
	];

	for (const sql of statements) {
		await env.CONTROL_PLANE_DB.prepare(sql).run();
	}
});
