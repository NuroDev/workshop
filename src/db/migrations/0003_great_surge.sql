ALTER TABLE `articles` RENAME COLUMN "region_code" TO "region";--> statement-breakpoint
ALTER TABLE `events` RENAME COLUMN "region_code" TO "region";--> statement-breakpoint
ALTER TABLE `articles` DROP COLUMN `region_name`;--> statement-breakpoint
ALTER TABLE `events` DROP COLUMN `region_name`;