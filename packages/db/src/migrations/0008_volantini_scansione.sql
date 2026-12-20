CREATE TABLE "volantini_auto_scan" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"ran_at" timestamp with time zone,
	"succeeded_at" timestamp with time zone,
	"queued" integer DEFAULT 0 NOT NULL,
	"errors" jsonb DEFAULT '[]'::jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "volantini_flyers" ADD COLUMN "cancelled_at" timestamp with time zone;