CREATE TABLE `news` (
	`created_at` integer NOT NULL,
	`id` integer PRIMARY KEY NOT NULL,
	`published_at` integer NOT NULL,
	`region_name` text,
	`region_code` text(2) NOT NULL,
	`title` text NOT NULL,
	`updated_at` integer NOT NULL,
	`url` text NOT NULL
);
