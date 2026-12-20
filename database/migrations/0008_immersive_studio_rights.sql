CREATE TABLE `immersive_studio_recitation_grants` (
	`reciter` integer NOT NULL,
	`surah` integer NOT NULL,
	`sha256` text NOT NULL,
	`bytes` integer NOT NULL,
	`license_id` text NOT NULL,
	PRIMARY KEY(`reciter`, `surah`),
	FOREIGN KEY (`license_id`) REFERENCES `immersive_asset_licenses`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "studio_recitation_size_check" CHECK("immersive_studio_recitation_grants"."bytes" BETWEEN 1 AND 50000000),
	CONSTRAINT "studio_recitation_reference_check" CHECK("immersive_studio_recitation_grants"."surah" BETWEEN 1 AND 114 AND "immersive_studio_recitation_grants"."reciter" > 0)
);
--> statement-breakpoint
CREATE TABLE `immersive_studio_translation_grants` (
	`translation_key` text NOT NULL,
	`sha256` text NOT NULL,
	`license_id` text NOT NULL,
	PRIMARY KEY(`translation_key`, `sha256`),
	FOREIGN KEY (`license_id`) REFERENCES `immersive_asset_licenses`(`id`) ON UPDATE no action ON DELETE no action
);
