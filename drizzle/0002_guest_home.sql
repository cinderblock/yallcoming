ALTER TABLE `person` ADD `home_token` text;--> statement-breakpoint
CREATE UNIQUE INDEX `person_homeToken_unique` ON `person` (`home_token`);