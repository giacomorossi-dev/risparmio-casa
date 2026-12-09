-- L'utente offline di sviluppo (quello dello stub di Clerk) diventa l'utente locale
-- unico, così i suoi dati restano (vedi getOrCreateLocalUser).
UPDATE "users" SET "email" = 'locale@risparmiocasa.local' WHERE "clerk_id" = 'user_offline_dev';--> statement-breakpoint
ALTER TABLE "users" DROP CONSTRAINT "users_clerk_id_unique";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "clerk_id";--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_email_unique" UNIQUE("email");