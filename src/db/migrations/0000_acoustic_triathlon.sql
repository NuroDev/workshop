CREATE TABLE `events` (
	`created_at` integer NOT NULL,
	`date_end` integer,
	`date_start` integer,
	`id` integer PRIMARY KEY NOT NULL,
	`logo` text NOT NULL,
	`prize` real,
	`region_name` text,
	`region_code` text(2) NOT NULL,
	`status` text NOT NULL,
	`tier` text,
	`title` text NOT NULL,
	`updated_at` integer NOT NULL,
	`url` text NOT NULL
);
