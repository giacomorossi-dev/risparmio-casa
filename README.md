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

Servono Node 24 (`.nvmrc`: `nvm use`), Bun 1.3 e Docker.

```bash
bun install
cp .env.example .env
docker compose up -d     # Postgres (5433)
bun run dev:bootstrap    # migrazioni + utente locale
bun dev
```

App → http://localhost:4100  •  API → http://localhost:4101

Porte da `.env` (`WEB_PORT` / `API_PORT`, allineate a `VITE_API_URL` / `WEB_ORIGIN`).

## Struttura

- `apps/web/` — sito TanStack Start (home e route delle sotto-app)
- `services/api/` — API Hono (in locale con `src/dev.ts`)
- `packages/` — `ui`, `db`, `i18n`, `api-client`, `config`, `dc` (client di doveconviene.it)
- `scripts/` — `dev-bootstrap`, `test-db`, `volantini-insegne`

## Comandi

```bash
bun run dev            # turbo dev --parallel (sito + API)
bun run build          # turbo build (genera anche services/api/openapi.json)
bun run lint           # biome check
bun run typecheck      # turbo typecheck
bun run test           # vitest in tutti i package
bun run test:e2e       # Playwright sul build SSR
```

I test del DB di Volantini girano su un database a parte, `risparmiocasa_test`,
letto da `TEST_DATABASE_URL` (senza, vengono saltati). `app.test.ts` e
`dispensa/router.test.ts` usano invece `DATABASE_URL`, cioè il DB di sviluppo.
`bun run db:test` crea e migra il database di test:

```bash
bun run db:test
cd services/api && TEST_DATABASE_URL=postgres://rc:rc@localhost:5433/risparmiocasa_test bunx vitest run
```

L'e2e della Dispensa è opt-in (serve il DB): `DISPENSA_E2E=1 bun run test:e2e`.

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
