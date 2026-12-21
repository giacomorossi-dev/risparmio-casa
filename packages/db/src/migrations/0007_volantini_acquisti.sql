CREATE TABLE "volantini_purchases" (
	"user_id" uuid NOT NULL,
	"id" text NOT NULL,
	"day" text NOT NULL,
	"retailer_slug" text,
	"retailer_name" text NOT NULL,
	"flyer_title" text,
	"flyer_url" text NOT NULL,
	"flyer_image" text,
	"page" integer,
	"product_name" text NOT NULL,
	"product_image" text,
	"query" text,
	"flyer_price" double precision,
	"paid_price" double precision NOT NULL,
	"quantity" double precision NOT NULL,
	"valid_until" text,
	"recorded_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "volantini_purchases_user_id_id_pk" PRIMARY KEY("user_id","id")
);
--> statement-breakpoint
ALTER TABLE "volantini_purchases" ADD CONSTRAINT "volantini_purchases_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "volantini_purchases_user_day_idx" ON "volantini_purchases" USING btree ("user_id","day");