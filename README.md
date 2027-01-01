# risparmiocasa.app

Monorepo di Risparmio Casa: un sito TanStack Start con le sotto-app (Quale
conviene, Dispensa, Utilità, Volantini), un'API Hono e Postgres. **Per ora gira solo in
locale**, senza login: c'è un unico utente locale.

Infrastruttura e servizi cloud (SST/AWS, deploy da GitHub, Neon, Sentry, Clerk,
Google Analytics, banner cookie) sono stati tolti il 9 dicembre 2026; la CI di
GitHub Actions, MailHog e le parti da sito pubblico (SEO, pagine legali e
contatti, service worker) il 10 dicembre, per rifarli più avanti: com'erano e
come recuperarli è in
[`docs/infra-e-cloud-archiviati.md`](docs/infra-e-cloud-archiviati.md). La CI è
tornata il 1 gennaio 2027 (`.github/workflows/ci.yml`).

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
bun run check          # tutto: lint, typecheck, test, build ed e2e
bun run db:backup      # copia del DB di sviluppo in backups/ (fuori da git)
bun run db:restore backups/<file>.dump   # la ripristina, dopo un backup dello stato attuale
```

Su ogni PR e su `main` GitHub lancia lint, typecheck, test ed e2e, compresi quelli
che usano il database (in locale si saltano senza `TEST_DATABASE_URL` e
`DISPENSA_E2E=1`). In locale `bun run check` lo lancia da solo l'hook di pre-push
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
(schede Offerte, Volantini, Lista della spesa; più Importa). Insegne e volantini letti da dc, i
prodotti letti dalle pagine da un modello locale, più preset, lista e località
dell'utente, stanno nel Postgres locale (tabelle `volantini_*`). Tutte le
richieste a dc passano da un'unica coda, una alla volta, con pause e retry.

Prima dell'uso:

1. Carica l'elenco delle insegne dal file di dove-conviene
   (altrimenti il primo `bun dev` lo costruisce da dc, in circa un'ora):
   `bun run volantini:insegne <cartella di dove-conviene>/data/retailers.json`
2. Importa preset, lista e località da `/volantini/importa`.

Flusso: **Scansiona** (elenca i volantini della zona, senza prodotti) →
**Scarica** o **Scarica tutti** (un volantino alla volta: le pagine vengono
lette da Qwen3-VL 4B tramite Ollama, circa 18–20 secondi a pagina; Annulla
ferma e riparte dalla pagina giusta) → **Cerca**, in locale e senza IA: i
prodotti hanno "pag. N" e il link apre su dc quella pagina.

Con **Leggi solo i volantini della spesa** (in **Impostazioni**, l'ingranaggio
in alto; accesa di partenza) il modello scrive prima di tutto se la pagina è
spesa (cibo, bevande, casa e igiene, animali): le pagine che non lo sono si
saltano senza leggerne i prodotti, e se le prime 2 pagine con prodotti non
sono spesa si salta il resto del volantino (i cataloghi di giocattoli,
addobbi, regali). Il pannello mostra "saltato: non è spesa (da pag. N)" e
**Leggi comunque** lo rilegge tutto.

Ollama sta nel progetto, in `.ollama/` (fuori da git): lo prepara
`dev:bootstrap` (copia da `~/.cache/dvc-extraction-test` se c'è, altrimenti
scarica) e lo avvia `bun run dev` con priorità bassa. L'API lo cerca su
`OLLAMA_URL` (predefinito `http://127.0.0.1:4102`, non la 11434 standard di Ollama).

Il livello delle risorse (Basso, Medio, Alto) si sceglie nella pagina:

| Livello | Pausa dopo ogni pagina | Memoria libera richiesta | A coda vuota |
|---|---|---|---|
| Basso | 1× la durata della pagina | 12 GB | modello liberato subito |
| Medio (predefinito) | 0,5× | 8 GB | dopo 10 minuti |
| Alto | nessuna | 8 GB | dopo 10 minuti |

La memoria contata è quella libera più quella del modello, se Ollama l'ha già
caricato (la pagina successiva la riusa). Sotto la soglia la coda si mette in
pausa da sola e riprende quando la memoria torna.

Se Ollama non risponde (non è avviato, o si è fermato) la coda si **ferma**: i
volantini restano in coda, il pannello dice il motivo e **Riprendi** (o un
nuovo Scarica) la fa ripartire. All'avvio l'API aspetta Ollama fino a 30
secondi. Se Ollama si ferma da solo, `bun run dev` lo riavvia (dopo 2, 10, poi
30 secondi); dopo 5 fermate di fila appena avviato smette, ma API e sito restano
accesi.

Altro:

- Con `bun dev` acceso l'elenco delle insegne si aggiorna da solo quando ha più
  di 7 giorni; i volantini scaduti vengono cancellati dopo 7 giorni dalla
  scadenza (senza scadenza, 7 giorni dopo l'ultima scansione).
- `VOLANTINI_JOBS=off` spegne questi lavori in background, compresa la ripresa
  della coda all'avvio (li accende solo `services/api/src/dev.ts`): se c'era
  qualcosa in coda, anche un volantino rimasto a metà da un riavvio, la coda
  resta ferma finché non si preme Riprendi.
- Non tenere acceso dove-conviene insieme all'API: sarebbero due code di
  richieste verso dc.
- I test non toccano mai dc, Photon né Ollama.
