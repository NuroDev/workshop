CREATE TABLE `brand_assets` (
	`brand_domain` text NOT NULL,
	`created_at` integer NOT NULL,
	`format` text NOT NULL,
	`height` integer,
	`kind` text NOT NULL,
	`r2_key` text NOT NULL,
	`source_url` text NOT NULL,
	`theme` text,
	`width` integer,
	PRIMARY KEY(`brand_domain`, `kind`, `r2_key`),
	FOREIGN KEY (`brand_domain`) REFERENCES `brands`(`domain`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `brand_assets_domain_idx` ON `brand_assets` (`brand_domain`);--> statement-breakpoint
CREATE TABLE `brands` (
	`description` text,
	`domain` text PRIMARY KEY NOT NULL,
	`extraction_version` integer DEFAULT 1 NOT NULL,
	`first_seen_at` integer NOT NULL,
	`last_refreshed_at` integer NOT NULL,
	`name` text,
	`palette_json` text,
	`primary_color` text,
	`quality` text NOT NULL,
	`theme_color` text
);
--> statement-breakpoint
CREATE INDEX `brands_last_refreshed_idx` ON `brands` (`last_refreshed_at`);--> statement-breakpoint
CREATE TABLE `domain_aliases` (
	`alias_domain` text PRIMARY KEY NOT NULL,
	`canonical_domain` text NOT NULL,
	FOREIGN KEY (`canonical_domain`) REFERENCES `brands`(`domain`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `extractions` (
	`domain` text NOT NULL,
	`error_code` text,
	`error_message` text,
	`finished_at` integer,
	`id` text PRIMARY KEY NOT NULL,
	`source` text NOT NULL,
	`started_at` integer NOT NULL,
	`status` text NOT NULL,
	`workflow_instance_id` text
);
--> statement-breakpoint
CREATE INDEX `extractions_domain_started_idx` ON `extractions` (`domain`,`started_at`);--> statement-breakpoint
CREATE TABLE `socials` (
	`brand_domain` text NOT NULL,
	`handle` text,
	`kind` text NOT NULL,
	`url` text NOT NULL,
	PRIMARY KEY(`brand_domain`, `kind`),
	FOREIGN KEY (`brand_domain`) REFERENCES `brands`(`domain`) ON UPDATE no action ON DELETE cascade
);
