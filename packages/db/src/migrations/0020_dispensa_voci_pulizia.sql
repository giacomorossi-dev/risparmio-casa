ALTER TABLE "dispensa_products" DROP CONSTRAINT "dispensa_products_level_range";--> statement-breakpoint
ALTER TABLE "dispensa_products" DROP CONSTRAINT "dispensa_products_section_id_dispensa_sections_id_fk";
--> statement-breakpoint
ALTER TABLE "dispensa_products" DROP COLUMN "name";--> statement-breakpoint
ALTER TABLE "dispensa_products" DROP COLUMN "section_id";--> statement-breakpoint
ALTER TABLE "dispensa_products" DROP COLUMN "tracking";--> statement-breakpoint
ALTER TABLE "dispensa_products" DROP COLUMN "level";--> statement-breakpoint
ALTER TABLE "dispensa_products" DROP COLUMN "level_checked_at";