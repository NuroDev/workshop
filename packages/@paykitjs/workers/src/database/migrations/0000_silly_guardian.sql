CREATE TABLE `paykit_customer` (
	`created_at` integer NOT NULL,
	`deleted_at` integer,
	`email` text,
	`id` text PRIMARY KEY NOT NULL,
	`metadata` text,
	`name` text,
	`provider` text DEFAULT '{}' NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `paykit_customer_deleted_at_idx` ON `paykit_customer` (`deleted_at`);--> statement-breakpoint
CREATE TABLE `paykit_entitlement` (
	`balance` integer,
	`created_at` integer NOT NULL,
	`customer_id` text NOT NULL,
	`feature_id` text NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`limit` integer,
	`next_reset_at` integer,
	`subscription_id` text,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `paykit_customer`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`feature_id`) REFERENCES `paykit_feature`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`subscription_id`) REFERENCES `paykit_subscription`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `paykit_entitlement_subscription_idx` ON `paykit_entitlement` (`subscription_id`);--> statement-breakpoint
CREATE INDEX `paykit_entitlement_customer_feature_idx` ON `paykit_entitlement` (`customer_id`,`feature_id`);--> statement-breakpoint
CREATE INDEX `paykit_entitlement_next_reset_idx` ON `paykit_entitlement` (`next_reset_at`);--> statement-breakpoint
CREATE TABLE `paykit_feature` (
	`created_at` integer NOT NULL,
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `paykit_invoice` (
	`amount` integer NOT NULL,
	`created_at` integer NOT NULL,
	`currency` text NOT NULL,
	`customer_id` text NOT NULL,
	`description` text,
	`hosted_url` text,
	`id` text PRIMARY KEY NOT NULL,
	`period_end_at` integer,
	`period_start_at` integer,
	`provider_data` text NOT NULL,
	`provider_id` text NOT NULL,
	`status` text NOT NULL,
	`subscription_id` text,
	`type` text NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `paykit_customer`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`subscription_id`) REFERENCES `paykit_subscription`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `paykit_invoice_customer_idx` ON `paykit_invoice` (`customer_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `paykit_invoice_subscription_idx` ON `paykit_invoice` (`subscription_id`);--> statement-breakpoint
CREATE INDEX `paykit_invoice_provider_idx` ON `paykit_invoice` (`provider_id`);--> statement-breakpoint
CREATE TABLE `paykit_metadata` (
	`created_at` integer NOT NULL,
	`data` text NOT NULL,
	`expires_at` integer,
	`id` text PRIMARY KEY NOT NULL,
	`provider_checkout_session_id` text,
	`provider_id` text NOT NULL,
	`type` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `paykit_metadata_checkout_session_unique` ON `paykit_metadata` (`provider_id`,`provider_checkout_session_id`);--> statement-breakpoint
CREATE TABLE `paykit_payment_method` (
	`created_at` integer NOT NULL,
	`customer_id` text NOT NULL,
	`deleted_at` integer,
	`id` text PRIMARY KEY NOT NULL,
	`is_default` integer DEFAULT false NOT NULL,
	`provider_data` text NOT NULL,
	`provider_id` text NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `paykit_customer`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `paykit_payment_method_customer_idx` ON `paykit_payment_method` (`customer_id`,`deleted_at`);--> statement-breakpoint
CREATE INDEX `paykit_payment_method_provider_idx` ON `paykit_payment_method` (`provider_id`);--> statement-breakpoint
CREATE TABLE `paykit_product` (
	`created_at` integer NOT NULL,
	`group` text DEFAULT '' NOT NULL,
	`hash` text,
	`id` text NOT NULL,
	`internal_id` text PRIMARY KEY NOT NULL,
	`is_default` integer DEFAULT false NOT NULL,
	`name` text NOT NULL,
	`price_amount` integer,
	`price_interval` text,
	`provider` text DEFAULT '{}' NOT NULL,
	`updated_at` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `paykit_product_id_version_unique` ON `paykit_product` (`id`,`version`);--> statement-breakpoint
CREATE INDEX `paykit_product_default_idx` ON `paykit_product` (`is_default`);--> statement-breakpoint
CREATE TABLE `paykit_product_feature` (
	`config` text,
	`created_at` integer NOT NULL,
	`feature_id` text NOT NULL,
	`limit` integer,
	`product_internal_id` text NOT NULL,
	`reset_interval` text,
	`updated_at` integer NOT NULL,
	PRIMARY KEY(`product_internal_id`, `feature_id`),
	FOREIGN KEY (`feature_id`) REFERENCES `paykit_feature`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`product_internal_id`) REFERENCES `paykit_product`(`internal_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `paykit_product_feature_feature_idx` ON `paykit_product_feature` (`feature_id`);--> statement-breakpoint
CREATE TABLE `paykit_subscription` (
	`cancel_at_period_end` integer DEFAULT false NOT NULL,
	`canceled` integer DEFAULT false NOT NULL,
	`canceled_at` integer,
	`created_at` integer NOT NULL,
	`current_period_end_at` integer,
	`current_period_start_at` integer,
	`customer_id` text NOT NULL,
	`ended_at` integer,
	`id` text PRIMARY KEY NOT NULL,
	`product_internal_id` text NOT NULL,
	`provider_data` text,
	`provider_id` text,
	`quantity` integer DEFAULT 1 NOT NULL,
	`scheduled_product_id` text,
	`started_at` integer,
	`status` text NOT NULL,
	`trial_ends_at` integer,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`customer_id`) REFERENCES `paykit_customer`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`product_internal_id`) REFERENCES `paykit_product`(`internal_id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `paykit_subscription_customer_status_idx` ON `paykit_subscription` (`customer_id`,`status`,`ended_at`);--> statement-breakpoint
CREATE INDEX `paykit_subscription_product_idx` ON `paykit_subscription` (`product_internal_id`);--> statement-breakpoint
CREATE INDEX `paykit_subscription_provider_idx` ON `paykit_subscription` (`provider_id`);--> statement-breakpoint
CREATE TABLE `paykit_webhook_event` (
	`error` text,
	`id` text PRIMARY KEY NOT NULL,
	`payload` text NOT NULL,
	`processed_at` integer,
	`provider_event_id` text NOT NULL,
	`provider_id` text NOT NULL,
	`received_at` integer NOT NULL,
	`status` text NOT NULL,
	`trace_id` text,
	`type` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `paykit_webhook_event_provider_unique` ON `paykit_webhook_event` (`provider_id`,`provider_event_id`);--> statement-breakpoint
CREATE INDEX `paykit_webhook_event_status_idx` ON `paykit_webhook_event` (`provider_id`,`status`);