CREATE TABLE "volantini_download_settings" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"level" text DEFAULT 'medium' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "volantini_flyer_products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"flyer_id" uuid NOT NULL,
	"page" integer NOT NULL,
	"position" integer NOT NULL,
	"name" text NOT NULL,
	"price" double precision,
	CONSTRAINT "volantini_flyer_products_flyer_page_position_unique" UNIQUE("flyer_id","page","position")
);
--> statement-breakpoint
CREATE TABLE "volantini_flyers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"dc_flyer_id" text NOT NULL,
	"url" text NOT NULL,
	"retailer_slug" text,
	"retailer_name" text NOT NULL,
	"title" text,
	"image_url" text NOT NULL,
	"category_slug" text NOT NULL,
	"validity" text,
	"expires_on" date,
	"publication_id" text,
	"status" text DEFAULT 'idle' NOT NULL,
	"error" text,
	"pages_total" integer,
	"pages_read" integer DEFAULT 0 NOT NULL,
	"queued_at" timestamp with time zone,
	"downloaded_at" timestamp with time zone,
	"last_seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "volantini_flyers_dc_flyer_id_unique" UNIQUE("dc_flyer_id")
);
--> statement-breakpoint
CREATE TABLE "volantini_place_flyers" (
	"place_key" text NOT NULL,
	"flyer_id" uuid NOT NULL,
	"distance" text,
	"seen_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "volantini_place_flyers_place_key_flyer_id_pk" PRIMARY KEY("place_key","flyer_id")
);
--> statement-breakpoint
ALTER TABLE "volantini_shopping_items" ADD COLUMN "page" integer;--> statement-breakpoint
ALTER TABLE "volantini_flyer_products" ADD CONSTRAINT "volantini_flyer_products_flyer_id_volantini_flyers_id_fk" FOREIGN KEY ("flyer_id") REFERENCES "public"."volantini_flyers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "volantini_place_flyers" ADD CONSTRAINT "volantini_place_flyers_flyer_id_volantini_flyers_id_fk" FOREIGN KEY ("flyer_id") REFERENCES "public"."volantini_flyers"("id") ON DELETE cascade ON UPDATE no action;