DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  google_places_key TEXT,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE leads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  place_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  address TEXT,
  phone_national TEXT,
  phone_digits TEXT,
  phone_type TEXT NOT NULL DEFAULT 'desconhecido',
  website_uri TEXT,
  site_type TEXT NOT NULL DEFAULT 'sem_site',
  rating REAL,
  rating_count INTEGER,
  maps_uri TEXT,
  segment TEXT,
  city TEXT,
  score INTEGER NOT NULL DEFAULT 0,
  approached INTEGER NOT NULL DEFAULT 0,
  approached_at INTEGER,
  collected_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX leads_phone_digits_idx ON leads (phone_digits);
