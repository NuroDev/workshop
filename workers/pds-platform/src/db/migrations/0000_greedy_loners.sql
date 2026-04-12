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
CREATE TABLE `blob_usage` (
	`created_at` integer NOT NULL,
	`date` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`object_count` integer DEFAULT 0 NOT NULL,
	`pds_instance_id` text NOT NULL,
	`storage_bytes_used` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`pds_instance_id`) REFERENCES `pds_instance`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `blob_usage_instance_date_idx` ON `blob_usage` (`pds_instance_id`,`date`);--> statement-breakpoint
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
CREATE TABLE `pds_domain` (
	`created_at` integer NOT NULL,
	`domain` text NOT NULL,
	`hostname_id` text,
	`hostname_status` text DEFAULT 'pending' NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`is_primary` integer DEFAULT false NOT NULL,
	`pds_instance_id` text NOT NULL,
	`type` text NOT NULL,
	`updated_at` integer NOT NULL,
	`verification_status` text DEFAULT 'pending' NOT NULL,
	`verification_token` text,
	`verified_at` integer,
	FOREIGN KEY (`pds_instance_id`) REFERENCES `pds_instance`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pds_domain_domain_unique` ON `pds_domain` (`domain`);--> statement-breakpoint
CREATE TABLE `pds_instance` (
	`created_at` integer NOT NULL,
	`data_location` text DEFAULT 'auto' NOT NULL,
	`did` text NOT NULL,
	`dispatch_script_name` text NOT NULL,
	`handle` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`pds_hostname` text NOT NULL,
	`provisioning_error` text,
	`r2_bucket_name` text NOT NULL,
	`signing_key_public` text NOT NULL,
	`status` text DEFAULT 'provisioning' NOT NULL,
	`tier` text DEFAULT 'free' NOT NULL,
	`updated_at` integer NOT NULL,
	`user_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `pds_instance_did_unique` ON `pds_instance` (`did`);--> statement-breakpoint
CREATE UNIQUE INDEX `pds_instance_dispatch_script_name_unique` ON `pds_instance` (`dispatch_script_name`);--> statement-breakpoint
CREATE UNIQUE INDEX `pds_instance_pds_hostname_unique` ON `pds_instance` (`pds_hostname`);--> statement-breakpoint
CREATE UNIQUE INDEX `pds_instance_r2_bucket_name_unique` ON `pds_instance` (`r2_bucket_name`);--> statement-breakpoint
CREATE UNIQUE INDEX `pds_instance_user_id_idx` ON `pds_instance` (`user_id`);--> statement-breakpoint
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
	`two_factor_enabled` integer DEFAULT false,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);--> statement-breakpoint
CREATE TABLE `user_settings` (
	`accent_color` text DEFAULT 'blue' NOT NULL,
	`created_at` integer NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`theme` text DEFAULT 'system' NOT NULL,
	`updated_at` integer NOT NULL,
	`user_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_settings_user_id_idx` ON `user_settings` (`user_id`);--> statement-breakpoint
CREATE TABLE `verification` (
	`created_at` integer,
	`expires_at` integer NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`identifier` text NOT NULL,
	`updated_at` integer,
	`value` text NOT NULL
);
