ALTER TABLE "dispensa_product_options" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "dispensa_product_tags" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "dispensa_tags" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "dispensa_product_options" CASCADE;--> statement-breakpoint
DROP TABLE "dispensa_product_tags" CASCADE;--> statement-breakpoint
DROP TABLE "dispensa_tags" CASCADE;--> statement-breakpoint
-- Il vincolo di option_id lo toglie già il DROP TABLE … CASCADE qui sopra (e Postgres
-- l'ha accorciato a 63 caratteri: il nome scritto da drizzle-kit non c'è).
ALTER TABLE "dispensa_products" DROP COLUMN "description";--> statement-breakpoint
ALTER TABLE "dispensa_stock_movements" DROP COLUMN "option_id";