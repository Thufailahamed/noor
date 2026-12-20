CREATE TABLE `immersive_asset_licenses` (
	`id` text PRIMARY KEY NOT NULL,
	`source` text NOT NULL,
	`creator` text NOT NULL,
	`license` text NOT NULL,
	`attribution` text NOT NULL,
	`acquired_at` integer NOT NULL,
	`verified_at` integer,
	`commercial` integer DEFAULT false NOT NULL,
	`redistribution` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE `immersive_theme_assets` (
	`id` text PRIMARY KEY NOT NULL,
	`theme_id` text NOT NULL,
	`license_id` text NOT NULL,
	`object_key` text NOT NULL,
	`kind` text NOT NULL,
	`mime` text NOT NULL,
	`sha256` text NOT NULL,
	`bytes` integer NOT NULL,
	FOREIGN KEY (`theme_id`) REFERENCES `immersive_themes`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`license_id`) REFERENCES `immersive_asset_licenses`(`id`) ON UPDATE no action ON DELETE no action,
	CONSTRAINT "immersive_asset_bytes_check" CHECK("immersive_theme_assets"."bytes" BETWEEN 1 AND 20000000)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `immersive_asset_variant_idx` ON `immersive_theme_assets` (`theme_id`,`kind`);--> statement-breakpoint
CREATE UNIQUE INDEX `immersive_asset_object_idx` ON `immersive_theme_assets` (`object_key`);--> statement-breakpoint
CREATE TABLE `immersive_themes` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`collection` text NOT NULL,
	`state` text DEFAULT 'draft' NOT NULL,
	`premium` integer DEFAULT false NOT NULL,
	`featured` integer DEFAULT false NOT NULL,
	`published_at` integer
);
--> statement-breakpoint
CREATE INDEX `immersive_themes_public_idx` ON `immersive_themes` (`state`,`published_at`);--> statement-breakpoint
CREATE TABLE `immersive_topic_passages` (
	`topic_id` text NOT NULL,
	`ordinal` integer NOT NULL,
	`surah` integer NOT NULL,
	`from_ayah` integer NOT NULL,
	`to_ayah` integer NOT NULL,
	PRIMARY KEY(`topic_id`, `ordinal`),
	FOREIGN KEY (`topic_id`) REFERENCES `immersive_topics`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "immersive_topic_passage_check" CHECK("immersive_topic_passages"."surah" BETWEEN 1 AND 114 AND "immersive_topic_passages"."from_ayah" BETWEEN 1 AND "immersive_topic_passages"."to_ayah" AND "immersive_topic_passages"."to_ayah" <= 286)
);
--> statement-breakpoint
CREATE TABLE `immersive_topics` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`language` text NOT NULL,
	`state` text DEFAULT 'draft' NOT NULL,
	`reviewed_by` text,
	`reviewed_at` integer,
	`review_reference` text
);
--> statement-breakpoint
CREATE INDEX `immersive_topics_public_idx` ON `immersive_topics` (`state`,`language`);