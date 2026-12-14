CREATE TABLE `circle_checkins` (
	`circle_id` text NOT NULL,
	`member_id` text NOT NULL,
	`day` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`circle_id`, `member_id`, `day`),
	FOREIGN KEY (`circle_id`) REFERENCES `circles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `circle_members`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `circle_checkins_day_idx` ON `circle_checkins` (`circle_id`,`day`);--> statement-breakpoint
CREATE TABLE `circle_juz` (
	`circle_id` text NOT NULL,
	`round` integer NOT NULL,
	`juz` integer NOT NULL,
	`member_id` text,
	`claimed_at` integer,
	`completed_at` integer,
	PRIMARY KEY(`circle_id`, `round`, `juz`),
	FOREIGN KEY (`circle_id`) REFERENCES `circles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`member_id`) REFERENCES `circle_members`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "circle_juz_range" CHECK("circle_juz"."juz" between 1 and 30)
);
--> statement-breakpoint
CREATE INDEX `circle_juz_member_idx` ON `circle_juz` (`member_id`);--> statement-breakpoint
CREATE TABLE `circle_members` (
	`id` text PRIMARY KEY NOT NULL,
	`circle_id` text NOT NULL,
	`user_id` text NOT NULL,
	`display_name` text NOT NULL,
	`role` text NOT NULL,
	`joined_at` integer NOT NULL,
	FOREIGN KEY (`circle_id`) REFERENCES `circles`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `circle_members_unique` ON `circle_members` (`circle_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `circle_members_user_idx` ON `circle_members` (`user_id`);--> statement-breakpoint
CREATE TABLE `circles` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`invite_code` text NOT NULL,
	`hijri_year` integer,
	`start_day` text,
	`end_day` text,
	`round` integer DEFAULT 1 NOT NULL,
	`rounds_completed` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `circles_invite_unique` ON `circles` (`invite_code`);