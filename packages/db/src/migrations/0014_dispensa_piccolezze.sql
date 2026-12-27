ALTER TABLE "dispensa_stock_ins" DROP CONSTRAINT "dispensa_stock_ins_pkey";--> statement-breakpoint
ALTER TABLE "dispensa_stock_ins" ADD CONSTRAINT "dispensa_stock_ins_user_id_id_pk" PRIMARY KEY("user_id","id");--> statement-breakpoint
ALTER TABLE "dispensa_stock_ins" ADD COLUMN "updated" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "dispensa_products" ADD CONSTRAINT "dispensa_products_level_range" CHECK ("dispensa_products"."level" between 0 and 3);