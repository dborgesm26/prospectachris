ALTER TABLE prospect_requests ADD COLUMN only_no_own_site integer NOT NULL DEFAULT 1;
--> statement-breakpoint
ALTER TABLE prospect_requests ADD COLUMN only_mobile integer NOT NULL DEFAULT 0;
