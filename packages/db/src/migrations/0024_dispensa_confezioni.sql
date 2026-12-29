CREATE TABLE "dispensa_packs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"pieces" integer DEFAULT 1 NOT NULL,
	"price" numeric(12, 4),
	"store_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dispensa_packs_pieces_range" CHECK ("dispensa_packs"."pieces" between 1 and 999)
);
--> statement-breakpoint
ALTER TABLE "dispensa_products" DROP CONSTRAINT "dispensa_products_pieces_per_pack_range";--> statement-breakpoint
ALTER TABLE "dispensa_products" DROP CONSTRAINT "dispensa_products_store_id_dispensa_stores_id_fk";
--> statement-breakpoint
ALTER TABLE "dispensa_links" ADD COLUMN "pack_id" uuid;--> statement-breakpoint
ALTER TABLE "dispensa_packs" ADD CONSTRAINT "dispensa_packs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispensa_packs" ADD CONSTRAINT "dispensa_packs_product_id_dispensa_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."dispensa_products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispensa_packs" ADD CONSTRAINT "dispensa_packs_store_id_dispensa_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."dispensa_stores"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "dispensa_packs_product_idx" ON "dispensa_packs" USING btree ("product_id");--> statement-breakpoint
ALTER TABLE "dispensa_links" ADD CONSTRAINT "dispensa_links_pack_id_dispensa_packs_id_fk" FOREIGN KEY ("pack_id") REFERENCES "public"."dispensa_packs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
-- Ogni marca riceve una confezione col prezzo, il negozio e i pezzi che aveva: niente si perde.
INSERT INTO "dispensa_packs" ("user_id", "product_id", "pieces", "price", "store_id", "created_at", "updated_at")
SELECT "user_id", "id", "pieces_per_pack", "package_price", "store_id", "created_at", "updated_at" FROM "dispensa_products";--> statement-breakpoint
-- La quantità della marca ora è quella di un pezzo: un pacco da 3 di 3 litri è 1 litro a pezzo.
UPDATE "dispensa_products" SET "package_qty" = "package_qty" / "pieces_per_pack"
WHERE "pieces_per_pack" > 1 AND "package_qty" IS NOT NULL;--> statement-breakpoint
ALTER TABLE "dispensa_products" DROP COLUMN "pieces_per_pack";--> statement-breakpoint
ALTER TABLE "dispensa_products" DROP COLUMN "package_price";--> statement-breakpoint
ALTER TABLE "dispensa_products" DROP COLUMN "store_id";