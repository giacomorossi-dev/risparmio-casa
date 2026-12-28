ALTER TABLE "dispensa_sections" ADD COLUMN "icon" text DEFAULT 'package' NOT NULL;--> statement-breakpoint
ALTER TABLE "dispensa_sections" ADD COLUMN "color" text DEFAULT 'grigio' NOT NULL;--> statement-breakpoint
ALTER TABLE "dispensa_sections" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Le categorie che c'erano: in ordine alfabetico, come la pagina le mostrava finora.
UPDATE "dispensa_sections" AS s SET "position" = o.n
FROM (
  SELECT "id", (row_number() OVER (PARTITION BY "user_id" ORDER BY "name", "id") - 1)::integer AS n
  FROM "dispensa_sections"
) AS o
WHERE s."id" = o."id";--> statement-breakpoint
-- Icona e colore per le categorie del foglio «Prodotti casa»; le altre restano pacco grigio.
UPDATE "dispensa_sections" SET "icon" = v.icon, "color" = v.color
FROM (VALUES
  ('Cucina', 'utensils', 'albicocca'),
  ('Igiene corpo', 'droplets', 'lavanda'),
  ('Igiene dentale', 'sparkles', 'cielo'),
  ('Lavastoviglie', 'cooking-pot', 'acqua'),
  ('Lavatrice', 'washing-machine', 'pervinca'),
  ('Pulizia casa', 'house', 'menta'),
  ('Pulizia pavimenti', 'brush-cleaning', 'salvia'),
  ('Pulizia sanitari', 'bath', 'rosa')
) AS v(name, icon, color)
WHERE "dispensa_sections"."name" = v.name;
