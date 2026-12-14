CREATE TABLE `revenuecat_customers` (
	`user_id` text PRIMARY KEY NOT NULL,
	`items` text NOT NULL,
	`checked_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
