CREATE TABLE prospect_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  segment TEXT NOT NULL,
  city TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  error_message TEXT,
  created_at INTEGER NOT NULL,
  started_at INTEGER,
  completed_at INTEGER,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
ALTER TABLE leads ADD COLUMN request_id INTEGER;
--> statement-breakpoint
ALTER TABLE leads ADD COLUMN note TEXT;
