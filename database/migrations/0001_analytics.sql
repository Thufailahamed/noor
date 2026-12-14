CREATE TABLE `analytics_events` (
	`id` text PRIMARY KEY NOT NULL,
	`install_id` text NOT NULL,
	`name` text NOT NULL,
	`props` text,
	`day` text NOT NULL,
	`occurred_at` integer NOT NULL,
	`received_at` integer NOT NULL,
	`platform` text NOT NULL,
	`app_version` text NOT NULL,
	`language` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `analytics_name_day_idx` ON `analytics_events` (`name`,`day`);--> statement-breakpoint
CREATE INDEX `analytics_install_day_idx` ON `analytics_events` (`install_id`,`day`);--> statement-breakpoint
CREATE INDEX `analytics_received_idx` ON `analytics_events` (`received_at`);