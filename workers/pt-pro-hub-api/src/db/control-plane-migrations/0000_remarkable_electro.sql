CREATE TABLE `custom_domains` (
	`cf_custom_hostname_id` text,
	`created_at` integer NOT NULL,
	`hostname` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`tenant_id` text NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `custom_domains_hostname_unique` ON `custom_domains` (`hostname`);--> statement-breakpoint
CREATE TABLE `tenants` (
	`created_at` integer NOT NULL,
	`custom_domain` text,
	`d1_database_id` text NOT NULL,
	`d1_database_name` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`owner_email` text NOT NULL,
	`plan` text DEFAULT 'trial' NOT NULL,
	`r2_bucket_name` text NOT NULL,
	`slug` text NOT NULL,
	`status` text DEFAULT 'provisioning' NOT NULL,
	`stripe_customer_id` text,
	`stripe_subscription_id` text,
	`trial_ends_at` integer,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tenants_slug_unique` ON `tenants` (`slug`);