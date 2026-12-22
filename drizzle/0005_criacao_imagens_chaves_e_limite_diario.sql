ALTER TABLE settings ADD COLUMN cloudflare_account_id TEXT;
--> statement-breakpoint
ALTER TABLE settings ADD COLUMN cloudflare_api_token TEXT;
--> statement-breakpoint
ALTER TABLE settings ADD COLUMN gemini_api_key TEXT;
--> statement-breakpoint
ALTER TABLE settings ADD COLUMN daily_image_limit INTEGER NOT NULL DEFAULT 30;
--> statement-breakpoint
CREATE TABLE creations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  provider TEXT NOT NULL,
  niche TEXT NOT NULL,
  image_type TEXT NOT NULL,
  style TEXT NOT NULL,
  format TEXT NOT NULL,
  prompt TEXT NOT NULL,
  blob_key TEXT NOT NULL,
  content_type TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE image_usage (
  day TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
