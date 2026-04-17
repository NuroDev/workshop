CREATE TABLE `attempts` (
	`duration_ms` integer,
	`error_message` text,
	`id` text PRIMARY KEY NOT NULL,
	`meta_json` text,
	`order_ref` text,
	`outcome` text NOT NULL,
	`price_cents` integer,
	`product_id` text NOT NULL,
	`started_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `checkout_profiles` (
	`card_brand` text,
	`card_ciphertext` text,
	`card_iv` text,
	`card_last4` text,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`label` text NOT NULL,
	`shipping_address_ciphertext` text,
	`shipping_address_iv` text,
	`shipping_name` text,
	`site_credentials_ciphertext` text,
	`site_credentials_iv` text,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `products` (
	`active` integer DEFAULT true NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`interval_seconds` integer DEFAULT 10 NOT NULL,
	`last_checked_at` integer,
	`last_in_stock_at` integer,
	`last_state` text DEFAULT 'unknown' NOT NULL,
	`mode` text DEFAULT 'notify' NOT NULL,
	`priority` text DEFAULT 'slow' NOT NULL,
	`profile_id` text,
	`site` text NOT NULL,
	`target_price_cents` integer,
	`title` text,
	`updated_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	`url` text NOT NULL,
	FOREIGN KEY (`profile_id`) REFERENCES `checkout_profiles`(`id`) ON UPDATE no action ON DELETE set null
);
