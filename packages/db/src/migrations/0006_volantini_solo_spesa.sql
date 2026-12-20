ALTER TABLE "volantini_download_settings" ADD COLUMN "only_groceries" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "volantini_flyers" ADD COLUMN "skipped_from_page" integer;--> statement-breakpoint
ALTER TABLE "volantini_flyers" ADD COLUMN "read_all" boolean DEFAULT false NOT NULL;