CREATE TYPE "public"."dispensa_choice" AS ENUM('quality', 'saving');--> statement-breakpoint
CREATE TABLE "dispensa_sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "dispensa_products" ALTER COLUMN "unit" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "dispensa_products" ADD COLUMN "brand" text;--> statement-breakpoint
ALTER TABLE "dispensa_products" ADD COLUMN "package_qty" numeric(12, 4);--> statement-breakpoint
ALTER TABLE "dispensa_products" ADD COLUMN "package_price" numeric(12, 4);--> statement-breakpoint
ALTER TABLE "dispensa_products" ADD COLUMN "store_id" uuid;--> statement-breakpoint
ALTER TABLE "dispensa_products" ADD COLUMN "choice" "dispensa_choice";--> statement-breakpoint
ALTER TABLE "dispensa_products" ADD COLUMN "note" text;--> statement-breakpoint
ALTER TABLE "dispensa_products" ADD COLUMN "section_id" uuid;--> statement-breakpoint
ALTER TABLE "dispensa_sections" ADD CONSTRAINT "dispensa_sections_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispensa_products" ADD CONSTRAINT "dispensa_products_store_id_dispensa_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."dispensa_stores"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispensa_products" ADD CONSTRAINT "dispensa_products_section_id_dispensa_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."dispensa_sections"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- I dati di prima nella forma nuova (0017 toglie le tabelle vecchie).
-- Le sezioni sono i tag di prima, col loro id e il loro nome.
INSERT INTO "dispensa_sections" ("id", "user_id", "name", "created_at")
SELECT "id", "user_id", "label", "created_at" FROM "dispensa_tags";--> statement-breakpoint
-- Una sezione per prodotto: il primo dei suoi tag per nome.
UPDATE "dispensa_products" p SET "section_id" = t."tag_id"
FROM (
  SELECT DISTINCT ON (pt."product_id") pt."product_id", pt."tag_id"
  FROM "dispensa_product_tags" pt JOIN "dispensa_tags" tg ON tg."id" = pt."tag_id"
  ORDER BY pt."product_id", tg."label", tg."id"
) t
WHERE t."product_id" = p."id";--> statement-breakpoint
-- La descrizione va nell'Extra.
UPDATE "dispensa_products" SET "note" = "description" WHERE "description" IS NOT NULL;--> statement-breakpoint
-- L'opzione più vecchia va nel prodotto (stelle 3 = ⭐, 1 = 💸); la sua nota vince.
UPDATE "dispensa_products" p SET
  "brand" = o."brand",
  "package_qty" = o."package_qty",
  "package_price" = o."package_price",
  "store_id" = o."store_id",
  "choice" = CASE o."quality" WHEN 3 THEN 'quality'::"dispensa_choice" WHEN 1 THEN 'saving'::"dispensa_choice" END,
  "note" = coalesce(o."note", p."note")
FROM (
  SELECT DISTINCT ON ("product_id") * FROM "dispensa_product_options"
  ORDER BY "product_id", "created_at", "id"
) o
WHERE o."product_id" = p."id";--> statement-breakpoint
-- Le altre opzioni diventano prodotti a sé: stesso nome, unità e sezione, a pezzi, senza scorta.
INSERT INTO "dispensa_products" (
  "user_id", "name", "unit", "tracking", "section_id",
  "brand", "package_qty", "package_price", "store_id", "choice", "note", "created_at", "updated_at"
)
SELECT
  p."user_id", p."name", p."unit", 'pieces', p."section_id",
  o."brand", o."package_qty", o."package_price", o."store_id",
  CASE o."quality" WHEN 3 THEN 'quality'::"dispensa_choice" WHEN 1 THEN 'saving'::"dispensa_choice" END,
  o."note", o."created_at", now()
FROM "dispensa_product_options" o JOIN "dispensa_products" p ON p."id" = o."product_id"
WHERE o."id" NOT IN (
  SELECT DISTINCT ON ("product_id") "id" FROM "dispensa_product_options"
  ORDER BY "product_id", "created_at", "id"
);
