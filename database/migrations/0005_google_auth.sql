CREATE TABLE `google_auth_attempts` (
	`state` text PRIMARY KEY NOT NULL,
	`app_challenge` text NOT NULL,
	`google_verifier` text,
	`subject` text,
	`email` text,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `google_auth_attempts_expiry_idx` ON `google_auth_attempts` (`expires_at`);--> statement-breakpoint
ALTER TABLE `users` ADD `google_subject` text;--> statement-breakpoint
CREATE UNIQUE INDEX `users_google_subject_unique` ON `users` (`google_subject`);