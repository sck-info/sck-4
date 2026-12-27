ALTER TABLE "jammings" ADD COLUMN "sheet_url" varchar(500);--> statement-breakpoint
ALTER TABLE "jammings" ADD COLUMN "sheet_synced_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "jammings" ADD COLUMN "sheet_sync_started_at" timestamp with time zone;