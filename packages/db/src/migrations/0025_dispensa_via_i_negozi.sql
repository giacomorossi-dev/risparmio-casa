-- Il negozio non sta più sulle confezioni né in una lista della Dispensa: si sceglie nel carico
-- tra le insegne dei Volantini (0026). Prima i vincoli e le colonne, poi la tabella.
ALTER TABLE "dispensa_packs" DROP CONSTRAINT IF EXISTS "dispensa_packs_store_id_dispensa_stores_id_fk";--> statement-breakpoint
ALTER TABLE "dispensa_stock_movements" DROP CONSTRAINT IF EXISTS "dispensa_stock_movements_store_id_dispensa_stores_id_fk";--> statement-breakpoint
ALTER TABLE "dispensa_packs" DROP COLUMN "store_id";--> statement-breakpoint
ALTER TABLE "dispensa_stock_movements" DROP COLUMN "store_id";--> statement-breakpoint
DROP TABLE "dispensa_stores";
