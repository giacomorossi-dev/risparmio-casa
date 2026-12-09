CREATE TYPE "public"."dispensa_movement_type" AS ENUM('add', 'remove');--> statement-breakpoint
CREATE TABLE "dispensa_product_options" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"brand" text,
	"store_id" uuid,
	"package_qty" numeric(12, 4) NOT NULL,
	"package_price" numeric(12, 4),
	"quality" smallint,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dispensa_product_tags" (
	"product_id" uuid NOT NULL,
	"tag_id" uuid NOT NULL,
	CONSTRAINT "dispensa_product_tags_product_id_tag_id_pk" PRIMARY KEY("product_id","tag_id")
);
--> statement-breakpoint
CREATE TABLE "dispensa_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"unit" text NOT NULL,
	"image_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dispensa_stock_movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"type" "dispensa_movement_type" NOT NULL,
	"quantity" integer NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"store_id" uuid,
	"option_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dispensa_stores" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"address" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "dispensa_tags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"label" text NOT NULL,
	"color" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "dispensa_product_options" ADD CONSTRAINT "dispensa_product_options_product_id_dispensa_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."dispensa_products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispensa_product_options" ADD CONSTRAINT "dispensa_product_options_store_id_dispensa_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."dispensa_stores"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispensa_product_tags" ADD CONSTRAINT "dispensa_product_tags_product_id_dispensa_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."dispensa_products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispensa_product_tags" ADD CONSTRAINT "dispensa_product_tags_tag_id_dispensa_tags_id_fk" FOREIGN KEY ("tag_id") REFERENCES "public"."dispensa_tags"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispensa_products" ADD CONSTRAINT "dispensa_products_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispensa_stock_movements" ADD CONSTRAINT "dispensa_stock_movements_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispensa_stock_movements" ADD CONSTRAINT "dispensa_stock_movements_product_id_dispensa_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."dispensa_products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispensa_stock_movements" ADD CONSTRAINT "dispensa_stock_movements_store_id_dispensa_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "public"."dispensa_stores"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispensa_stock_movements" ADD CONSTRAINT "dispensa_stock_movements_option_id_dispensa_product_options_id_fk" FOREIGN KEY ("option_id") REFERENCES "public"."dispensa_product_options"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispensa_stores" ADD CONSTRAINT "dispensa_stores_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispensa_tags" ADD CONSTRAINT "dispensa_tags_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;