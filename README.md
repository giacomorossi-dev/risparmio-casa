# risparmiocasa.app

Monorepo di Risparmio Casa: un sito TanStack Start con le sotto-app (Quale
conviene, Dispensa, Utilità, Volantini), un'API Hono e Postgres. **Per ora gira solo in
locale**, senza login: c'è un unico utente locale.

Infrastruttura e servizi cloud (SST/AWS, deploy da GitHub, Neon, Sentry, Clerk,
Google Analytics, banner cookie) sono stati tolti il 9 dicembre 2026; la CI di
GitHub Actions, MailHog e le parti da sito pubblico (SEO, pagine legali e
contatti, service worker) il 10 dicembre, per rifarli più avanti: com'erano e
come recuperarli è in
[`docs/infra-e-cloud-archiviati.md`](docs/infra-e-cloud-archiviati.md). Non c'è
CI: lint, typecheck, test ed e2e si lanciano in locale.

## Avvio

Servono Node 26 (`.nvmrc`: `nvm use`), Bun 1.4 e Docker.

```bash
bun install
cp .env.example .env
bun run dev:bootstrap    # Postgres (5433), migrazioni, utente locale, DB di test, Chromium per gli e2e
bun dev
```

App → http://localhost:4100  •  API → http://localhost:4101

Porte da `.env` (`WEB_PORT` / `API_PORT`, allineate a `VITE_API_URL` / `WEB_ORIGIN`).

## Struttura

- `apps/web/` — sito TanStack Start (home e route delle sotto-app)
- `services/api/` — API Hono (in locale con `src/dev.ts`)
- `packages/` — `ui`, `db`, `i18n`, `api-client`, `config`, `dc` (client di doveconviene.it)
- `scripts/` — `dev-bootstrap`, `test-db`, `db-backup`, `db-restore`, `volantini-insegne`

## Comandi

```bash
bun run dev            # turbo dev (sito + API)
bun run build          # turbo build (genera anche services/api/openapi.json)
bun run lint           # biome check
bun run typecheck      # turbo typecheck
bun run test           # vitest in tutti i package
bun run test:e2e       # Playwright sul build SSR
bun run check          # tutto: lint, typecheck, test, build ed e2e (al posto della CI)
bun run db:backup      # copia del DB di sviluppo in backups/ (fuori da git)
bun run db:restore backups/<file>.dump   # la ripristina, dopo un backup dello stato attuale
```

Non c'è CI: `bun run check` lo lancia da solo l'hook di pre-push
(`.githooks/pre-push`, attivato da `bun install`); `git push --no-verify` lo salta. Il DB di sviluppo ha i
dati veri: fai un `bun run db:backup` prima di operazioni rischiose
(migrazioni a mano, aggiornamenti di Postgres).

Postgres è la 18 (`compose.yml`). Per passare a una versione nuova: `bun run
db:backup`, `docker compose down`, sposta `.docker/pg`, cambia l'immagine,
`docker compose up -d --wait`, `bun run db:restore <backup>` e `bun run
db:test`. Così è stato fatto il passaggio dalla 17 l'11 dicembre 2026.

I test dell'API che usano il database girano tutti su un database a parte,
`risparmiocasa_test`, letto da `TEST_DATABASE_URL` (dall'ambiente o dal `.env`;
senza, vengono saltati). Nei test anche `DATABASE_URL` punta lì: il DB di
sviluppo non viene mai toccato. `bun run db:test` (lo fa anche `dev:bootstrap`)
crea e migra il database di test, poi basta `bun run test`.

L'e2e della Dispensa è opt-in (serve il DB): `DISPENSA_E2E=1 bun run test:e2e`,
con `bun dev` fermo. Avvia l'API sul DB di test.

## Volantini

Ricerca dei prodotti nei volantini di doveconviene.it ("dc"), su `/volantini`
(pagine Risultati, Preset, Lista, Importa). Insegne, volantini e prodotti letti
da dc, più preset, lista e località dell'utente, stanno nel Postgres locale
(tabelle `volantini_*`). Tutte le richieste a dc passano da un'unica coda, una
alla volta, con pause e retry.

Prima dell'uso:

1. Carica l'elenco delle insegne dal file di dove-conviene
   (altrimenti il primo `bun dev` lo costruisce da dc, in circa un'ora):
   `bun run volantini:insegne <cartella di dove-conviene>/data/retailers.json`
2. Importa preset, lista e località da `/volantini/importa`.

Poi:

- Con `bun dev` acceso l'elenco delle insegne si aggiorna da solo quando ha più
  di 7 giorni; i volantini non usati da 7 giorni vengono cancellati.
- `VOLANTINI_JOBS=off` spegne questi lavori in background (li accende solo
  `services/api/src/dev.ts`).
- Non tenere acceso dove-conviene insieme all'API: sarebbero due code di
  richieste verso dc.
- I test non toccano mai dc né Photon.
