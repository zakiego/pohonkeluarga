CREATE TABLE `tree_share_link` (
	`id` text PRIMARY KEY NOT NULL,
	`tree_id` text NOT NULL,
	`role` text DEFAULT 'viewer' NOT NULL,
	`token_hash` text NOT NULL,
	`created_by` text NOT NULL,
	`expires_at` integer,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL,
	FOREIGN KEY (`tree_id`) REFERENCES `tree`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `tree_share_link_token_hash_unique` ON `tree_share_link` (`token_hash`);--> statement-breakpoint
CREATE INDEX `tree_share_link_tree_idx` ON `tree_share_link` (`tree_id`);