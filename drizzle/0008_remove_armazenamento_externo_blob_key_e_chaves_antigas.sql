DELETE FROM creations WHERE image_data IS NULL;
--> statement-breakpoint
ALTER TABLE creations DROP COLUMN blob_key;
--> statement-breakpoint
ALTER TABLE settings DROP COLUMN cloudflare_account_id;
--> statement-breakpoint
ALTER TABLE settings DROP COLUMN cloudflare_api_token;
--> statement-breakpoint
ALTER TABLE settings DROP COLUMN gemini_api_key;
