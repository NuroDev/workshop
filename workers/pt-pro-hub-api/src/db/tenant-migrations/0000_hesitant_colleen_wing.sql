CREATE TABLE `account` (
	`access_token` text,
	`access_token_expires_at` integer,
	`account_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`id_token` text,
	`password` text,
	`provider_id` text NOT NULL,
	`refresh_token` text,
	`refresh_token_expires_at` integer,
	`scope` text,
	`updated_at` integer NOT NULL,
	`user_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `body_measurements` (
	`bicep_left` integer,
	`bicep_right` integer,
	`body_fat_pct` integer,
	`calf_left` integer,
	`calf_right` integer,
	`chest` integer,
	`client_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`hips` integer,
	`id` text PRIMARY KEY NOT NULL,
	`measured_at` integer NOT NULL,
	`notes` text,
	`thigh_left` integer,
	`thigh_right` integer,
	`waist` integer,
	`weight` integer,
	FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `clients` (
	`avatar_url` text,
	`created_at` integer NOT NULL,
	`date_of_birth` text,
	`email` text,
	`emergency_contact_name` text,
	`emergency_contact_phone` text,
	`first_name` text NOT NULL,
	`gender` text,
	`id` text PRIMARY KEY NOT NULL,
	`last_name` text NOT NULL,
	`notes` text,
	`phone` text,
	`status` text DEFAULT 'active' NOT NULL,
	`trainer_id` text NOT NULL,
	`updated_at` integer NOT NULL,
	`user_id` text,
	FOREIGN KEY (`trainer_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `conversation_participants` (
	`conversation_id` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`joined_at` integer NOT NULL,
	`user_id` text NOT NULL,
	FOREIGN KEY (`conversation_id`) REFERENCES `conversations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `conversations` (
	`created_at` integer NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`name` text,
	`type` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `daily_macro_logs` (
	`calories` integer,
	`carbs` integer,
	`client_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`date` text NOT NULL,
	`fat` integer,
	`id` text PRIMARY KEY NOT NULL,
	`notes` text,
	`protein` integer,
	FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `exercise_logs` (
	`client_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`exercise_id` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`notes` text,
	`performed_at` integer NOT NULL,
	`session_id` text,
	`sets` text,
	FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`exercise_id`) REFERENCES `exercises`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`session_id`) REFERENCES `sessions`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `exercises` (
	`category` text NOT NULL,
	`created_at` integer NOT NULL,
	`created_by` text,
	`description` text,
	`difficulty` text,
	`equipment` text,
	`id` text PRIMARY KEY NOT NULL,
	`instructions` text,
	`is_global` integer DEFAULT false NOT NULL,
	`name` text NOT NULL,
	`primary_muscle_group` text,
	`secondary_muscle_groups` text,
	`thumbnail_url` text,
	`updated_at` integer NOT NULL,
	`video_type` text,
	`video_url` text,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `habit_logs` (
	`completed` integer DEFAULT false NOT NULL,
	`date` text NOT NULL,
	`habit_id` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	FOREIGN KEY (`habit_id`) REFERENCES `habits`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `habits` (
	`client_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`days_of_week` text,
	`description` text,
	`id` text PRIMARY KEY NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`name` text NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `invoices` (
	`amount` integer NOT NULL,
	`client_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`currency` text DEFAULT 'gbp' NOT NULL,
	`due_at` integer,
	`id` text PRIMARY KEY NOT NULL,
	`paid_at` integer,
	`payment_plan_id` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`stripe_invoice_id` text,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`payment_plan_id`) REFERENCES `payment_plans`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `macro_targets` (
	`calories` integer,
	`carbs` integer,
	`client_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`fat` integer,
	`id` text PRIMARY KEY NOT NULL,
	`protein` integer,
	`type` text DEFAULT 'training' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `meal_items` (
	`calories` integer,
	`carbs` integer,
	`fat` integer,
	`id` text PRIMARY KEY NOT NULL,
	`meal_id` text NOT NULL,
	`name` text NOT NULL,
	`protein` integer,
	`quantity` text,
	`sort_order` integer NOT NULL,
	`unit` text,
	FOREIGN KEY (`meal_id`) REFERENCES `meals`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `meal_plans` (
	`client_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`created_by` text,
	`description` text,
	`end_date` text,
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`start_date` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`target_calories` integer,
	`target_carbs` integer,
	`target_fat` integer,
	`target_protein` integer,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `meals` (
	`day_of_week` integer,
	`id` text PRIMARY KEY NOT NULL,
	`meal_plan_id` text NOT NULL,
	`name` text NOT NULL,
	`notes` text,
	`sort_order` integer NOT NULL,
	FOREIGN KEY (`meal_plan_id`) REFERENCES `meal_plans`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `messages` (
	`content` text NOT NULL,
	`conversation_id` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`read_at` integer,
	`sender_id` text NOT NULL,
	`sent_at` integer NOT NULL,
	FOREIGN KEY (`conversation_id`) REFERENCES `conversations`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`sender_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `notifications` (
	`body` text,
	`created_at` integer NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`read_at` integer,
	`reference_id` text,
	`title` text NOT NULL,
	`type` text NOT NULL,
	`user_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `passkey` (
	`aaguid` text,
	`backed_up` integer DEFAULT false NOT NULL,
	`counter` integer DEFAULT 0 NOT NULL,
	`created_at` integer,
	`credential_id` text NOT NULL,
	`device_type` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`name` text,
	`public_key` text NOT NULL,
	`transports` text,
	`user_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `passkey_credential_id_unique` ON `passkey` (`credential_id`);--> statement-breakpoint
CREATE TABLE `payment_plans` (
	`amount` integer NOT NULL,
	`client_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`currency` text DEFAULT 'gbp' NOT NULL,
	`ends_at` integer,
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`sessions_included` integer,
	`sessions_remaining` integer,
	`starts_at` integer,
	`status` text DEFAULT 'active' NOT NULL,
	`stripe_payment_intent_id` text,
	`stripe_subscription_id` text,
	`type` text NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `personal_records` (
	`achieved_at` integer NOT NULL,
	`client_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`exercise_id` text NOT NULL,
	`exercise_log_id` text,
	`id` text PRIMARY KEY NOT NULL,
	`reps` integer,
	`type` text NOT NULL,
	`weight` integer,
	FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`exercise_id`) REFERENCES `exercises`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`exercise_log_id`) REFERENCES `exercise_logs`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `progress_photos` (
	`angle` text,
	`client_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`photo_url` text NOT NULL,
	`taken_at` integer NOT NULL,
	FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `session` (
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`ip_address` text,
	`token` text NOT NULL,
	`updated_at` integer NOT NULL,
	`user_agent` text,
	`user_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `session_token_unique` ON `session` (`token`);--> statement-breakpoint
CREATE TABLE `session_attendees` (
	`client_id` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`status` text DEFAULT 'invited' NOT NULL,
	FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`session_id`) REFERENCES `sessions`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`cancellation_reason` text,
	`client_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`duration` integer NOT NULL,
	`google_calendar_event_id` text,
	`id` text PRIMARY KEY NOT NULL,
	`location` text,
	`notes` text,
	`scheduled_at` integer NOT NULL,
	`status` text DEFAULT 'scheduled' NOT NULL,
	`title` text NOT NULL,
	`trainer_id` text NOT NULL,
	`trainer_notes` text,
	`type` text DEFAULT 'one_on_one' NOT NULL,
	`updated_at` integer NOT NULL,
	`workout_id` text,
	FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`trainer_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`workout_id`) REFERENCES `workouts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `supplements` (
	`client_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`dosage` text,
	`frequency` text,
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`notes` text,
	`reminder_time` text,
	FOREIGN KEY (`client_id`) REFERENCES `clients`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `tenant_settings` (
	`brand_name` text,
	`cancellation_policy` text,
	`created_at` integer NOT NULL,
	`currency` text DEFAULT 'gbp' NOT NULL,
	`google_calendar_id` text,
	`google_calendar_refresh_token` text,
	`id` text PRIMARY KEY NOT NULL,
	`logo_url` text,
	`primary_color` text,
	`secondary_color` text,
	`session_duration` integer DEFAULT 60 NOT NULL,
	`stripe_account_id` text,
	`timezone` text DEFAULT 'Europe/London' NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `two_factor` (
	`backup_codes` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`secret` text NOT NULL,
	`user_id` text NOT NULL,
	`verified` integer DEFAULT true,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `user` (
	`created_at` integer NOT NULL,
	`email` text NOT NULL,
	`email_verified` integer DEFAULT false NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`image` text,
	`name` text NOT NULL,
	`role` text DEFAULT 'client' NOT NULL,
	`two_factor_enabled` integer DEFAULT false,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);--> statement-breakpoint
CREATE TABLE `verification` (
	`created_at` integer,
	`expires_at` integer NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`updated_at` integer,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `workout_exercises` (
	`duration` integer,
	`exercise_id` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`notes` text,
	`reps` text,
	`rest_after` integer,
	`rpe` integer,
	`section_id` text NOT NULL,
	`sets` integer,
	`sort_order` integer NOT NULL,
	`tempo` text,
	`weight` text,
	FOREIGN KEY (`exercise_id`) REFERENCES `exercises`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`section_id`) REFERENCES `workout_sections`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `workout_sections` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`rest_between_rounds` integer,
	`rounds` integer DEFAULT 1,
	`sort_order` integer NOT NULL,
	`type` text DEFAULT 'normal' NOT NULL,
	`workout_id` text NOT NULL,
	FOREIGN KEY (`workout_id`) REFERENCES `workouts`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `workouts` (
	`created_at` integer NOT NULL,
	`created_by` text,
	`description` text,
	`difficulty` text,
	`estimated_duration` integer,
	`id` text PRIMARY KEY NOT NULL,
	`is_template` integer DEFAULT false NOT NULL,
	`name` text NOT NULL,
	`type` text,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE no action
);
