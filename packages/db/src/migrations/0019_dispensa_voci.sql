CREATE TABLE "dispensa_groups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"name" text NOT NULL,
	"section_id" uuid,
	"tracking" "dispensa_tracking" DEFAULT 'pieces' NOT NULL,
	"level" smallint,
	"level_checked_at" timestamp with time zone,
	"low_below" numeric(12, 4),
	"full_from" numeric(12, 4),
	"count_unit" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "dispensa_groups_level_range" CHECK ("dispensa_groups"."level" between 0 and 3)
);
--> statement-breakpoint
ALTER TABLE "dispensa_products" ADD COLUMN "group_id" uuid;--> statement-breakpoint
-- Una voce per ogni gruppo di prima: stesso utente, stessa sezione, stesso nome (senza
-- maiuscole né spazi ai lati), come le «alternative» di «ti serve». Il nome è quello del
-- prodotto più vecchio; a occhio se lo era uno dei prodotti, col livello e il controllo
-- più alti tra quelli a occhio.
INSERT INTO "dispensa_groups" (
  "user_id", "name", "section_id", "tracking", "level", "level_checked_at", "created_at", "updated_at"
)
SELECT
  "user_id",
  (array_agg("name" ORDER BY "created_at", "id"))[1],
  "section_id",
  CASE WHEN bool_or("tracking" = 'level') THEN 'level' ELSE 'pieces' END::"dispensa_tracking",
  max("level") FILTER (WHERE "tracking" = 'level'),
  max("level_checked_at") FILTER (WHERE "tracking" = 'level'),
  min("created_at"),
  now()
FROM "dispensa_products"
GROUP BY "user_id", "section_id", lower(trim("name"));--> statement-breakpoint
UPDATE "dispensa_products" p SET "group_id" = g."id"
FROM "dispensa_groups" g
WHERE g."user_id" = p."user_id"
  AND g."section_id" IS NOT DISTINCT FROM p."section_id"
  AND lower(trim(g."name")) = lower(trim(p."name"));--> statement-breakpoint
ALTER TABLE "dispensa_products" ALTER COLUMN "group_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "dispensa_groups" ADD CONSTRAINT "dispensa_groups_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispensa_groups" ADD CONSTRAINT "dispensa_groups_section_id_dispensa_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."dispensa_sections"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dispensa_products" ADD CONSTRAINT "dispensa_products_group_id_dispensa_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."dispensa_groups"("id") ON DELETE cascade ON UPDATE no action;