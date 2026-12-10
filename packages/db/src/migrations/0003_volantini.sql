CREATE TABLE "volantini_catalog_state" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone,
	"partial" jsonb,
	"last_error" text
);
--> statement-breakpoint
CREATE TABLE "volantini_flyer_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"flyer_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"name" text NOT NULL,
	"price" double precision,
	"image_url" text
);
--> statement-breakpoint
CREATE TABLE "volantini_flyers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"url" text NOT NULL,
	"retailer_slug" text,
	"retailer_name" text NOT NULL,
	"title" text,
	"image_url" text NOT NULL,
	"category_slug" text NOT NULL,
	"valid_until" text,
	"read_at" timestamp with time zone DEFAULT now() NOT NULL,
	"last_used_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "volantini_flyers_url_unique" UNIQUE("url")
);
--> statement-breakpoint
CREATE TABLE "volantini_presets" (
	"user_id" uuid NOT NULL,
	"id" text NOT NULL,
	"name" text NOT NULL,
	"retailers" jsonb NOT NULL,
	"products" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "volantini_presets_user_id_id_pk" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
CREATE TABLE "volantini_retailers" (
	"slug" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"image_url" text NOT NULL,
	"category_slug" text NOT NULL,
	"kind" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "volantini_settings" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"active_preset_id" text,
	"place" jsonb
);
--> statement-breakpoint
CREATE TABLE "volantini_shopping_items" (
	"user_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"product_name" text NOT NULL,
	"product_image" text,
	"price" double precision,
	"flyer_name" text NOT NULL,
	"flyer_url" text NOT NULL,
	"valid_until" text,
	"retailer_slug" text,
	"flyer_title" text,
	"flyer_image" text,
	"query" text,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL,
	"purchased" boolean DEFAULT false NOT NULL,
	CONSTRAINT "volantini_shopping_items_user_id_position_pk" PRIMARY KEY("user_id","position")
);
--> statement-breakpoint
ALTER TABLE "volantini_flyer_products" ADD CONSTRAINT "volantini_flyer_products_flyer_id_volantini_flyers_id_fk" FOREIGN KEY ("flyer_id") REFERENCES "public"."volantini_flyers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "volantini_presets" ADD CONSTRAINT "volantini_presets_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "volantini_settings" ADD CONSTRAINT "volantini_settings_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "volantini_shopping_items" ADD CONSTRAINT "volantini_shopping_items_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "volantini_flyer_products_flyer_id_idx" ON "volantini_flyer_products" USING btree ("flyer_id");--> statement-breakpoint
CREATE INDEX "volantini_flyers_last_used_at_idx" ON "volantini_flyers" USING btree ("last_used_at");