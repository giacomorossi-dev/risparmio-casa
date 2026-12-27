CREATE TABLE "dispensa_links" (
	"user_id" uuid NOT NULL,
	"product_key" text NOT NULL,
	"product_id" uuid NOT NULL,
	CONSTRAINT "dispensa_links_user_id_product_key_pk" PRIMARY KEY("user_id","product_key")
);
--> statement-breakpoint
CREATE TABLE "dispensa_stock_ins" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "dispensa_links" ADD CONSTRAINT "dispensa_links_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispensa_links" ADD CONSTRAINT "dispensa_links_product_id_dispensa_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."dispensa_products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispensa_stock_ins" ADD CONSTRAINT "dispensa_stock_ins_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;