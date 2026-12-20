CREATE TABLE `account_deletion_requests` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`status` text DEFAULT 'pending' NOT NULL,
	`confirmation_method` text DEFAULT 'password' NOT NULL,
	`failure_code` text,
	`requested_at` integer NOT NULL,
	`processed_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `account_deletion_requests_user_idx` ON `account_deletion_requests` (`user_id`,`requested_at`);--> statement-breakpoint
CREATE TABLE `cuisine_preferences` (
	`user_id` text PRIMARY KEY NOT NULL,
	`cuisines` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `daily_schedules` (
	`user_id` text PRIMARY KEY NOT NULL,
	`wake_time` text,
	`bedtime` text,
	`work_hours_start` text,
	`work_hours_end` text,
	`study_hours_start` text,
	`study_hours_end` text,
	`meal_times` text,
	`daily_step_goal` integer,
	`hydration_reminders` integer DEFAULT true NOT NULL,
	`workout_reminders` integer DEFAULT true NOT NULL,
	`timezone` text DEFAULT 'UTC' NOT NULL,
	`spans_midnight` integer DEFAULT false NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `dietary_preferences` (
	`user_id` text PRIMARY KEY NOT NULL,
	`diet_preferences` text NOT NULL,
	`disliked_ingredients` text,
	`cooking_preferences` text,
	`food_budget` text,
	`weekly_budget` real,
	`budget_currency` text,
	`budget_period` text,
	`meals_per_day` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `dietary_restrictions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`restriction_type` text NOT NULL,
	`value` text NOT NULL,
	`structured_note` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `dietary_restrictions_user_type_value_unique` ON `dietary_restrictions` (`user_id`,`restriction_type`,`value`);--> statement-breakpoint
CREATE INDEX `dietary_restrictions_user_idx` ON `dietary_restrictions` (`user_id`);--> statement-breakpoint
CREATE TABLE `notification_preferences` (
	`user_id` text PRIMARY KEY NOT NULL,
	`categories` text NOT NULL,
	`permission_status` text DEFAULT 'undetermined' NOT NULL,
	`permission_asked_at` integer,
	`enabled` integer DEFAULT false NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `onboarding_answers` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`step_id` text NOT NULL,
	`step_number` integer DEFAULT 1 NOT NULL,
	`answer` text NOT NULL,
	`completed` integer DEFAULT false NOT NULL,
	`skipped` integer DEFAULT false NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`answered_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `onboarding_answers_user_step_unique` ON `onboarding_answers` (`user_id`,`step_id`);--> statement-breakpoint
CREATE INDEX `onboarding_answers_user_idx` ON `onboarding_answers` (`user_id`);--> statement-breakpoint
CREATE TABLE `profile_assets` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`kind` text DEFAULT 'avatar' NOT NULL,
	`object_key` text NOT NULL,
	`content_type` text NOT NULL,
	`size_bytes` integer NOT NULL,
	`width` integer,
	`height` integer,
	`checksum` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `profile_assets_object_key_unique` ON `profile_assets` (`object_key`);--> statement-breakpoint
CREATE INDEX `profile_assets_user_kind_idx` ON `profile_assets` (`user_id`,`kind`);--> statement-breakpoint
CREATE TABLE `security_events` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`event_type` text NOT NULL,
	`metadata` text,
	`request_id` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `security_events_user_created_idx` ON `security_events` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `security_events_type_created_idx` ON `security_events` (`event_type`,`created_at`);--> statement-breakpoint
CREATE TABLE `sync_operations` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`client_operation_id` text NOT NULL,
	`entity` text NOT NULL,
	`operation` text NOT NULL,
	`payload_hash` text,
	`status` text DEFAULT 'processed' NOT NULL,
	`result` text,
	`retry_count` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`processed_at` integer,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sync_operations_user_client_unique` ON `sync_operations` (`user_id`,`client_operation_id`);--> statement-breakpoint
CREATE INDEX `sync_operations_user_status_idx` ON `sync_operations` (`user_id`,`status`);--> statement-breakpoint
CREATE TABLE `training_preferences` (
	`user_id` text PRIMARY KEY NOT NULL,
	`experience` text,
	`activity_level` text,
	`preferred_training` text,
	`preferred_location` text,
	`weekly_workout_frequency` integer,
	`workout_duration_minutes` integer,
	`custom_duration_minutes` integer,
	`preferred_workout_days` text,
	`preferred_workout_time` text,
	`schedule_flexible` integer DEFAULT true NOT NULL,
	`constraints` text,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `user_devices` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`device_identifier_hash` text NOT NULL,
	`device_name` text,
	`device_type` text DEFAULT 'unknown' NOT NULL,
	`platform` text DEFAULT 'unknown' NOT NULL,
	`last_active_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_devices_user_identifier_unique` ON `user_devices` (`user_id`,`device_identifier_hash`);--> statement-breakpoint
CREATE INDEX `user_devices_user_idx` ON `user_devices` (`user_id`);--> statement-breakpoint
CREATE TABLE `user_equipment` (
	`user_id` text PRIMARY KEY NOT NULL,
	`equipment` text NOT NULL,
	`no_equipment` integer DEFAULT false NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `user_measurements` (
	`user_id` text PRIMARY KEY NOT NULL,
	`height_cm` real,
	`current_weight_kg` real,
	`target_weight_kg` real,
	`waist_cm` real,
	`chest_cm` real,
	`hips_cm` real,
	`arms_cm` real,
	`thighs_cm` real,
	`body_fat_percent` real,
	`source_units` text DEFAULT 'metric' NOT NULL,
	`measured_at` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE `onboarding_progress` ADD `current_step_id` text;--> statement-breakpoint
ALTER TABLE `onboarding_progress` ADD `flow_version` integer DEFAULT 3 NOT NULL;--> statement-breakpoint
ALTER TABLE `onboarding_progress` ADD `version` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `sessions` ADD `device_id` text;--> statement-breakpoint
ALTER TABLE `sessions` ADD `device_name` text;--> statement-breakpoint
ALTER TABLE `sessions` ADD `device_type` text DEFAULT 'unknown';--> statement-breakpoint
ALTER TABLE `sessions` ADD `platform` text DEFAULT 'unknown';--> statement-breakpoint
ALTER TABLE `sessions` ADD `last_active_at` integer;--> statement-breakpoint
ALTER TABLE `user_consents` ADD `source` text DEFAULT 'app' NOT NULL;--> statement-breakpoint
CREATE INDEX `user_consents_lookup_idx` ON `user_consents` (`user_id`,`consent_type`,`version`);--> statement-breakpoint
ALTER TABLE `user_goals` ADD `secondary_goals` text;--> statement-breakpoint
ALTER TABLE `user_goals` ADD `version` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `user_preferences` ADD `version` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `user_profiles` ADD `preferred_name` text;--> statement-breakpoint
ALTER TABLE `user_profiles` ADD `country_code` text;--> statement-breakpoint
ALTER TABLE `user_profiles` ADD `version` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `verifications` ADD `attempts` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `verifications` ADD `last_attempt_at` integer;--> statement-breakpoint
CREATE INDEX `verifications_lookup_idx` ON `verifications` (`identifier`,`purpose`);--> statement-breakpoint
ALTER TABLE `fasting_preferences` ADD `enabled` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `fasting_preferences` ADD `schedule` text;--> statement-breakpoint
ALTER TABLE `fasting_preferences` ADD `version` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `prayer_preferences` ADD `enabled` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `prayer_preferences` ADD `scheduling_aware` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `prayer_preferences` ADD `show_on_dashboard` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `prayer_preferences` ADD `reminders_enabled` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `prayer_preferences` ADD `time_display_enabled` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `prayer_preferences` ADD `manual_adjustment_minutes` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `prayer_preferences` ADD `city_mode` text DEFAULT 'manual_city' NOT NULL;--> statement-breakpoint
ALTER TABLE `prayer_preferences` ADD `hijri_calendar_enabled` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `prayer_preferences` ADD `version` integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE `ramadan_preferences` ADD `enabled` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `ramadan_preferences` ADD `focus` text;--> statement-breakpoint
ALTER TABLE `ramadan_preferences` ADD `workout_periods` text;--> statement-breakpoint
ALTER TABLE `ramadan_preferences` ADD `non_fasting_days` text;--> statement-breakpoint
ALTER TABLE `ramadan_preferences` ADD `suhoor_reminders` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `ramadan_preferences` ADD `iftar_reminders` integer DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE `ramadan_preferences` ADD `version` integer DEFAULT 1 NOT NULL;