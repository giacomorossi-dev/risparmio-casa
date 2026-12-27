CREATE TABLE "dispensa_product_images" (
	"product_id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"content_type" text NOT NULL,
	"data" "bytea" NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "dispensa_product_images" ADD CONSTRAINT "dispensa_product_images_product_id_dispensa_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."dispensa_products"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispensa_product_images" ADD CONSTRAINT "dispensa_product_images_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispensa_products" DROP COLUMN "image_url";