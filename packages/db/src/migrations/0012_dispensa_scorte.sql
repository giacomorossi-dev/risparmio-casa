CREATE TYPE "public"."dispensa_tracking" AS ENUM('pieces', 'level');--> statement-breakpoint
ALTER TABLE "dispensa_products" ADD COLUMN "tracking" "dispensa_tracking" DEFAULT 'pieces' NOT NULL;--> statement-breakpoint
ALTER TABLE "dispensa_products" ADD COLUMN "level" smallint;--> statement-breakpoint
ALTER TABLE "dispensa_products" ADD COLUMN "level_checked_at" timestamp with time zone;