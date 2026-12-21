CREATE TABLE "volantini_categories" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"list" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"by_product" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "volantini_categories" ADD CONSTRAINT "volantini_categories_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;