ALTER TABLE leads ADD COLUMN source TEXT NOT NULL DEFAULT 'google';
--> statement-breakpoint
ALTER TABLE leads ADD COLUMN opening_hours TEXT;
--> statement-breakpoint
ALTER TABLE leads ADD COLUMN instagram_uri TEXT;
--> statement-breakpoint
ALTER TABLE leads ADD COLUMN latitude REAL;
--> statement-breakpoint
ALTER TABLE leads ADD COLUMN longitude REAL;
