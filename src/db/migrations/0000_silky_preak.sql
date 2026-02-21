CREATE TABLE `events` (
	`created_at` integer NOT NULL,
	`date_end` text,
	`date_start` text,
	`id` integer PRIMARY KEY NOT NULL,
	`logo` text,
	`prize` text,
	`region` text,
	`status` text,
	`tier` text,
	`title` text NOT NULL,
	`updated_at` integer NOT NULL,
	`url` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `match_map_scores` (
	`attack` integer,
	`created_at` integer NOT NULL,
	`defense` integer,
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`map_id` integer NOT NULL,
	`overtime` integer,
	`position` integer NOT NULL,
	`total` integer,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`map_id`) REFERENCES `match_maps`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `match_map_scores_map_position_unique` ON `match_map_scores` (`map_id`,`position`);--> statement-breakpoint
CREATE TABLE `match_maps` (
	`created_at` integer NOT NULL,
	`duration` integer,
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`map_name` text,
	`map_number` integer NOT NULL,
	`match_id` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`match_id`) REFERENCES `matches`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `match_maps_match_map_unique` ON `match_maps` (`match_id`,`map_number`);--> statement-breakpoint
CREATE TABLE `match_teams` (
	`created_at` integer NOT NULL,
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`match_id` integer NOT NULL,
	`position` integer NOT NULL,
	`score` integer,
	`team_id` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`match_id`) REFERENCES `matches`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `match_teams_match_position_unique` ON `match_teams` (`match_id`,`position`);--> statement-breakpoint
CREATE UNIQUE INDEX `match_teams_match_team_unique` ON `match_teams` (`match_id`,`team_id`);--> statement-breakpoint
CREATE TABLE `matches` (
	`best_of` integer,
	`created_at` integer NOT NULL,
	`event_id` integer,
	`id` integer PRIMARY KEY NOT NULL,
	`patch` text,
	`scheduled_at` text,
	`status` text,
	`updated_at` integer NOT NULL,
	`url` text NOT NULL,
	FOREIGN KEY (`event_id`) REFERENCES `events`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `player_match_map_stats` (
	`acs` real,
	`adr` real,
	`agent` text,
	`assists` integer,
	`created_at` integer NOT NULL,
	`deaths` integer,
	`first_deaths` integer,
	`first_kills` integer,
	`hs_percent` real,
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kast` real,
	`kills` integer,
	`map_id` integer NOT NULL,
	`player_id` integer NOT NULL,
	`plus_minus` integer,
	`team_id` integer,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`map_id`) REFERENCES `match_maps`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`player_id`) REFERENCES `players`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `player_map_stats_unique` ON `player_match_map_stats` (`map_id`,`player_id`);--> statement-breakpoint
CREATE TABLE `players` (
	`created_at` integer NOT NULL,
	`id` integer PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`real_name` text,
	`team_id` integer,
	`updated_at` integer NOT NULL,
	`url` text,
	FOREIGN KEY (`team_id`) REFERENCES `teams`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `teams` (
	`created_at` integer NOT NULL,
	`id` integer PRIMARY KEY NOT NULL,
	`logo` text,
	`name` text NOT NULL,
	`region` text,
	`updated_at` integer NOT NULL,
	`url` text
);
