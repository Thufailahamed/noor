CREATE TABLE `wave_participants` (
	`id` text PRIMARY KEY NOT NULL,
	`credential_hash` text NOT NULL,
	`user_id` text,
	`created_at` integer NOT NULL,
	`last_used_at` integer NOT NULL,
	`revoked_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `wave_participants_credential_idx` ON `wave_participants` (`credential_hash`);--> statement-breakpoint
CREATE INDEX `wave_participants_user_idx` ON `wave_participants` (`user_id`);--> statement-breakpoint
CREATE INDEX `wave_participants_used_idx` ON `wave_participants` (`last_used_at`);