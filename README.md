# risparmiocasa.app

Monorepo di Risparmio Casa: un sito TanStack Start con le sotto-app (Quale
conviene, Dispensa, Utilità), un'API Hono e Postgres. **Per ora gira solo in
locale**, senza login: c'è un unico utente locale.

Infrastruttura e servizi cloud (SST/AWS, deploy da GitHub, Neon, Sentry, Clerk,
Google Analytics, banner cookie) sono stati tolti il 9 dicembre 2026, per
rifarli più avanti: com'erano e come recuperarli è in
[`docs/infra-e-cloud-archiviati.md`](docs/infra-e-cloud-archiviati.md).

## Avvio

```bash
bun install
cp .env.example .env
docker compose up -d     # Postgres (5433) e MailHog
bun run dev:bootstrap    # migrazioni + utente locale
bun dev
```

App → http://localhost:4100  •  API → http://localhost:4101  •  MailHog UI → http://localhost:8025

Porte da `.env` (`WEB_PORT` / `API_PORT`, allineate a `VITE_API_URL` / `WEB_ORIGIN`).

## Struttura

- `apps/web/` — sito TanStack Start (home e route delle sotto-app)
- `services/api/` — API Hono (in locale con `src/dev.ts`)
- `packages/` — `ui`, `db`, `i18n`, `api-client`, `config`
- `scripts/` — `dev-bootstrap`

## Comandi

```bash
bun run dev            # turbo dev --parallel (sito + API)
bun run build          # turbo build (genera anche services/api/openapi.json)
bun run lint           # biome check
bun run typecheck      # turbo typecheck
bun run test           # vitest in tutti i package
bun run test:e2e       # Playwright sul build SSR
```

I test dell'API usano un Postgres vero e senza `DATABASE_URL` vengono saltati:

```bash
cd services/api && DATABASE_URL=postgres://rc:rc@localhost:5433/risparmiocasa bunx vitest run
```

L'e2e della Dispensa è opt-in (serve il DB): `DISPENSA_E2E=1 bun run test:e2e`.
