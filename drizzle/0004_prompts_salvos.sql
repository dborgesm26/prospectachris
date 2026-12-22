CREATE TABLE saved_prompts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  niche TEXT NOT NULL,
  company_name TEXT,
  category TEXT NOT NULL DEFAULT 'Sites',
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
