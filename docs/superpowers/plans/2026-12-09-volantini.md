# Volantini Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** portare la ricerca nei volantini di `dove-conviene-scraper` in risparmio-casa come sotto-app "Volantini" (`/volantini`), con tutto salvato nel Postgres locale e l'importazione una tantum dei dati che il proprietario ha oggi in dove-conviene.

**Architecture:** il codice che parla con doveconviene.it ("dc") e le regole pure di preset/lista/località diventano il pacchetto `packages/dc` (`@rc/dc`, due ingressi: `@rc/dc/model` per web e API, `@rc/dc/server` solo per l'API). L'API Hono aggiunge il modulo `services/api/src/modules/volantini/` (elenco insegne e volantini nel DB, route JSON tipizzate, stream NDJSON della ricerca, importazione). Il sito aggiunge `features/volantini/` e le route `/volantini/*`: i componenti di dove-conviene rifatti con `@rc/ui`, i dati letti e salvati via API invece che da `localStorage`.

**Tech Stack:** bun 1.3 + turbo; Hono + @hono/zod-openapi + @hono/node-server (Node, via tsx); Drizzle + pg; TanStack Start/Router; Base UI shadcn (`@rc/ui`); cheerio; vitest; Playwright.

**Spec:** `docs/superpowers/specs/2026-12-09-volantini-design.md` (leggerlo prima di ogni task). Sorgente da portare: `/home/giacomo/Workspace/Giacomo Rossi/dove-conviene-scraper` (in sola lettura: non si tocca).

## Global Constraints

- Tutte le richieste a dc passano da un'unica coda, una alla volta, con pause, retry e rispetto di `Retry-After`; **nessun test tocca il dc vero** (né Photon).
- Tabelle con prefisso `volantini_`, in una migrazione Drizzle nuova.
- Un volantino (con i suoi prodotti) si cancella **7 giorni dopo l'ultima ricerca che l'ha usato**.
- Elenco insegne: aggiornamento se ha più di 7 giorni; un parziale più vecchio di 2 giorni riparte da zero; un elenco nuovo sotto l'80% del vecchio viene scartato; l'elenco si sostituisce in una sola transazione.
- Un volantino letto senza prodotti non si salva.
- Nessun login: tutte le route `/api/volantini/*` passano da `localUser()` e leggono `c.get('userId')`.
- `APPS`: `tier: 'premium'`; tema `.theme-volantini` rosso corallo; pagine `/volantini`, `/volantini/preset`, `/volantini/lista`, `/volantini/importa`.
- Primitivi UI mancanti con `shadcn add <x>` (variante Base UI) in `packages/ui/src/components/ui/`, ognuno col suo wrapper in `components/<x>.tsx`; le app importano solo dai wrapper.
- Scritture con `sec-fetch-site: cross-site` → 403. Il server locale ascolta su `127.0.0.1` salvo `API_HOST`.
- I lavori in background (aggiornamento elenco, pulizia volantini) partono **solo** da `services/api/src/dev.ts`, mai da `createApp()`; si spengono con `VOLANTINI_JOBS=off` (e2e).
- I test che usano il DB girano su un database a parte, `risparmiocasa_test`, letto da `TEST_DATABASE_URL`; senza, si saltano.
- `Bun.gunzipSync` → `gunzipSync` di `node:zlib`; niente API Bun nel codice portato.
- TypeScript del repo: `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes` (campi opzionali assegnabili a `undefined` tipizzati `?: T | undefined`). Biome: `bunx biome check --write` sui file toccati, nessun override nuovo in `biome.json`.
- Testi dell'interfaccia in italiano, quelli di dove-conviene.
- Solo locale: niente deploy né servizi online. Commit con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; **niente push** senza richiesta del proprietario.

## Review Focus

1. **Aprire Volantini non deve scrivere niente.** Nessun `PUT` prima che lo stato sia caricato, né per i valori iniziali: altrimenti una lista vuota sovrascrive i dati salvati, o il Volantini "vuoto" smette di esserlo e l'importazione diventa impossibile. → test del saver (Task 12) e e2e "apre Volantini senza salvare nulla" (Task 13).
2. **Una ricerca abbandonata smette di leggere da dc.** Pagina chiusa o client disconnesso: il server deve fermare il generatore, sia con la disconnessione (Node) sia con l'annullo esplicito (`sendBeacon` in `text/plain`, same-site). → test su server vero (Task 7).
3. **Due ricerche sullo stesso volantino nuovo nello stesso momento** → un solo download da dc, una sola riga. → test del flyer store (Task 6).
4. **Nessun lavoro in background fuori da `dev.ts`.** `createApp()` (test, OpenAPI) e gli e2e (`VOLANTINI_JOBS=off`) non devono mai avviare la costruzione dell'elenco (un'ora di richieste a dc). → test di `startVolantiniJobs` (Task 10) e env in `playwright.config.ts`.
5. **Un salvataggio fallito si vede.** Con l'API spenta il proprietario deve sapere che preset e lista non sono salvati. → test del saver (errore esposto) e banner nella pagina (Task 12/13).

---

### Task 1: DB — tabelle Volantini, database di test, connessione condivisa

**Files:**
- Modify: `packages/db/src/schema.ts` (tabelle in fondo), `packages/db/src/index.ts` (export)
- Create: `packages/db/src/migrations/0003_volantini.sql` (generata)
- Modify: `packages/db/src/client.ts` (`max: 10`), `services/api/src/lib/request.ts` (memo)
- Create: `scripts/test-db.ts`; Modify: `package.json` (root, script `db:test`), `turbo.json` (`TEST_DATABASE_URL` in `globalPassThroughEnv`), `.env.example` (`TEST_DATABASE_URL=postgres://rc:rc@localhost:5433/risparmiocasa_test`)
- Create: `services/api/vitest.config.ts`, `services/api/src/test/db.ts`
- Test: `services/api/src/lib/request.test.ts`, `services/api/src/modules/volantini/schema.test.ts`

**Interfaces:**
- Produces (in `@rc/db`): tabelle Drizzle `volantiniRetailers`, `volantiniCatalogState`, `volantiniFlyers`, `volantiniFlyerProducts`, `volantiniPresets`, `volantiniShoppingItems`, `volantiniSettings` e i tipi `$inferSelect`/`$inferInsert` corrispondenti (`VolantiniRetailer`, `NewVolantiniRetailer`, …).
- Produces: `getDb(): Database` restituisce sempre la stessa istanza per processo.
- Produces (`services/api/src/test/db.ts`): `export const testDatabaseUrl: string | undefined` (da `TEST_DATABASE_URL`; **lancia** se il nome del DB non finisce con `_test`), `export const describeWithTestDb` (= `describe.skipIf(!testDatabaseUrl)`), `export const testDb = (): Database`, `export const newTestUser = (db: Database): Promise<string>` (inserisce `users` con email `test-${randomUUID()}@test.local`, ritorna l'id), `export const resetCommonTables = (db: Database): Promise<void>` (svuota `volantini_retailers`, `volantini_catalog_state`, `volantini_flyers`).

Colonne (snake_case via `casing`; timestamp sempre `withTimezone`):

| Tabella | Colonne |
|---|---|
| `volantini_retailers` | `slug` text PK, `name` text, `image_url` text, `category_slug` text, `kind` text (`'store'`/`'brand'`), tutte not null |
| `volantini_catalog_state` | `id` smallint PK default 1, `updated_at` timestamptz null, `partial` jsonb `$type<BuildState>()` null, `last_error` text null |
| `volantini_flyers` | `id` uuid PK `gen_random_uuid()`, `url` text not null **unique**, `retailer_slug` text null, `retailer_name` text not null, `title` text null, `image_url` text not null, `category_slug` text not null, `valid_until` text null, `read_at` + `last_used_at` timestamptz not null default now; indice su `last_used_at` |
| `volantini_flyer_products` | `id` uuid PK, `flyer_id` uuid FK → flyers cascade, `position` integer, `name` text, `price` doublePrecision null, `image_url` text null; indice su `flyer_id` |
| `volantini_presets` | `user_id` uuid FK → users cascade, `id` text, `name` text, `retailers` jsonb `$type<string[]>()`, `products` jsonb `$type<ProductQuery[]>()`, `created_at`, `updated_at`; PK (`user_id`, `id`) |
| `volantini_shopping_items` | `user_id` FK cascade, `position` integer, `product_name`, `product_image` null, `price` doublePrecision null, `flyer_name`, `flyer_url`, `valid_until` text null, `retailer_slug` null, `flyer_title` null, `flyer_image` null, `query` null, `added_at` timestamptz, `purchased` boolean; PK (`user_id`, `position`) |
| `volantini_settings` | `user_id` uuid PK FK cascade, `active_preset_id` text null, `place` jsonb `$type<Place>()` null |

I tipi `BuildState`, `ProductQuery`, `Place` arrivano nel Task 2/4: in questo task dichiarali in `schema.ts` come tipi strutturali locali minimi (`type JsonPlace = { name: string; zip: string | null; lat: number; lng: number }` ecc.), così `@rc/db` non dipende da `@rc/dc`.

- [ ] **Step 1: test della connessione condivisa** (`services/api/src/lib/request.test.ts`)

```ts
it('getDb riusa la stessa connessione', () => {
  process.env.DATABASE_URL ??= 'postgres://rc:rc@localhost:5433/risparmiocasa';
  expect(getDb()).toBe(getDb());
});
```

- [ ] **Step 2:** `cd services/api && bunx vitest run src/lib/request.test.ts` → FAIL (due istanze diverse).
- [ ] **Step 3:** `getDb()` memoizza l'istanza per URL in una variabile di modulo; in `createDb` il `Pool` passa a `max: 10` (il `max: 1` era per Lambda; ora un processo serve ricerca, salvataggi e lavori in background).
- [ ] **Step 4:** rilancia → PASS.
- [ ] **Step 5: database di test.** `scripts/test-db.ts`: dall'URL di `DATABASE_URL` costruisce quello del DB `postgres`, crea `risparmiocasa_test` se in `pg_database` non c'è, poi lancia `bun run db:migrate` in `packages/db` con `DATABASE_URL` = URL di test. Script root: `"db:test": "bun --env-file=.env run scripts/test-db.ts"`. `services/api/vitest.config.ts` con `test: { fileParallelism: false }` (i test Volantini svuotano tabelle comuni: non possono girare in parallelo).
- [ ] **Step 6: test dello schema** (`services/api/src/modules/volantini/schema.test.ts`, dentro `describeWithTestDb`)

```ts
it('cancellare un volantino cancella i suoi prodotti', ...)
// inserisce un volantino + 2 prodotti, cancella il volantino,
// expect(prodotti di quel flyer_id).toHaveLength(0)
it('cancellare un utente cancella preset, lista e impostazioni', ...)
// newTestUser, una riga in ciascuna delle 3 tabelle, delete users → 0 righe ciascuna
it("l'URL di un volantino è unico", ...)
// secondo insert con lo stesso url → rejects
```

- [ ] **Step 7:** `TEST_DATABASE_URL=postgres://rc:rc@localhost:5433/risparmiocasa_test bunx vitest run src/modules/volantini/schema.test.ts` → FAIL (tabelle assenti).
- [ ] **Step 8:** aggiungi le tabelle a `schema.ts`, esportale da `index.ts`; `cd packages/db && DATABASE_URL=postgres://rc:rc@localhost:5433/risparmiocasa bunx drizzle-kit generate --name volantini`; `bun run db:test`; applica anche al DB di sviluppo (`bun run db:migrate` in `packages/db` con `DATABASE_URL` di sviluppo).
- [ ] **Step 9:** rilancia lo Step 7 → PASS; `bun run typecheck` → ok.
- [ ] **Step 10: Commit** — `feat(db): tabelle di Volantini e database di test`

---

### Task 2: `@rc/dc/model` — tipi e regole di preset, lista e località

**Files:**
- Create: `packages/dc/package.json` (`name: @rc/dc`, `exports: { "./model": "./src/model/index.ts", "./server": "./src/server/index.ts" }`, scripts `typecheck`/`test` come `@rc/db`, dep `cheerio`, devDeps `@rc/config`, `typescript`, `vitest`, `@types/node`), `packages/dc/tsconfig.json` (extends `../config/tsconfig.lib.json`)
- Create in `packages/dc/src/model/`: `types.ts` (da `shared/types.ts`), `categories.ts` (da `shared/categories.ts`), `format.ts`, `places.ts`, `presets.ts`, `shopping.ts` (da `src/lib/` di dove-conviene), `doveconviene-import.ts` (nuovo), `index.ts` (barrel)
- Test: `format.test.ts`, `places.test.ts`, `presets.test.ts`, `shopping.test.ts` (portati), `doveconviene-import.test.ts` (nuovo)

**Interfaces:**
- Produces: tutti i tipi di `shared/types.ts` (`Place`, `PlaceSuggestion`, `Product`, `Retailer`, `BuildProgress`, `CatalogStatus`, `Flyer`, `ProductQuery`, `ScrapeRequest`, `ScrapeMessage`) e di `categories.ts` (`BASE_URL`, `CATEGORIES`, `categorySlug`, `categoryBySlug`).
- Produces: le funzioni **pure** di `presets.ts`, `shopping.ts`, `places.ts`, `format.ts` con le firme di oggi, **senza** quelle che leggono o scrivono `localStorage` (`loadPresets`, `savePresets`, `loadActivePresetId`, `saveActivePresetId`, `loadLegacyActivePlace`, `loadShoppingList`, `saveShoppingList`, `loadPlace`, `savePlace`). Restano tra le altre `parsePresets`, `storedPresetPlace`, `resolveLegacyRetailers`, `keepKnown`, `createPreset`, `applyDraft`, `copyName`, `mostRecent`, `byName`, `countsLabel`, `parseShoppingList`, `itemsFromLists`, `initialShoppingList`, `itemKey`, `toggleItem`, `groupByFlyer`…, `DEFAULT_PLACE`, `placeLabel`, `parsePlace`, `formatPrice`, `parseDay`, `formatDate`.
- Produces (`doveconviene-import.ts`):

```ts
export const DOVE_CONVIENE_KEYS = {
  presets: 'dove-conviene:presets',
  activePreset: 'dove-conviene:active-preset',
  shoppingList: 'dove-conviene:shopping-list',
  lists: 'dove-conviene:lists',
  place: 'dove-conviene:place',
} as const;

export interface DoveConvieneData {
  /** Almeno una chiave dove-conviene:* con un valore stringa. */
  hasData: boolean;
  presets: Preset[];
  activePresetId: string | null;
  place: Place | null;
  shoppingList: ShoppingItem[];
  /** Insegne di preset vecchi che l'elenco non riconosce (verranno perse). */
  unresolved: { preset: string; names: string[] }[];
  /** Ci sono preset vecchi da risolvere ma l'elenco insegne è vuoto. */
  needsCatalog: boolean;
}

export function readDoveConvieneExport(
  raw: Readonly<Record<string, unknown>>,
  catalog: readonly Pick<Retailer, 'name' | 'slug'>[],
  now?: number,
): DoveConvieneData;
```

Regola (dalla spec): esattamente quello che dove-conviene mostra all'avvio. Preset = `parsePresets` poi, se il catalogo non è vuoto, `resolveLegacyRetailers`; preset attivo = l'id salvato se esiste tra i preset, altrimenti `mostRecent`; lista = `initialShoppingList(shoppingList, lists, now)`; località = `parsePlace(place) ?? storedPresetPlace(presets, activePresetRaw)`. Valori non stringa ignorati.

- [ ] **Step 1:** copia i quattro test di dove-conviene (`src/lib/{format,places,presets,shopping}.test.ts`) in `packages/dc/src/model/`; cambia solo l'import (`bun:test` → `vitest`) e togli i casi delle funzioni di `localStorage` rimosse.
- [ ] **Step 2:** scrivi `doveconviene-import.test.ts`:

```ts
it("legge preset, preset attivo, lista e località come dove-conviene all'avvio")
// raw con presets [P1 aggiornato ieri, P2 oggi], active-preset = P1.id, shopping-list [1 voce],
// place Rimini → presets.length 2, activePresetId P1.id, shoppingList.length 1, place.name 'Rimini'
it("risolve per nome le insegne dei preset vecchi con l'elenco")
// preset con flyers [{ name: 'Conad' }], catalog [{ name: 'Conad', slug: 'conad' }]
// → presets[0].retailers ['conad'], unresolved [], needsCatalog false
it("segnala le insegne vecchie che l'elenco non conosce")
// flyers [{ name: 'Sconosciuta' }] → unresolved [{ preset: 'Spesa', names: ['Sconosciuta'] }]
it('con elenco vuoto e preset vecchi chiede prima le insegne')
// catalog [] → needsCatalog true
it('senza lista usa le vecchie liste nominate')
// solo dove-conviene:lists con 2 prodotti → shoppingList.length 2, tutti purchased false
it('preset attivo sparito: diventa attivo il più recente')
it('località dei formati vecchi: quella del preset attivo')
// niente chiave place, preset attivo con place Bologna → place.name 'Bologna'
it('senza chiavi dove-conviene non c’è niente da importare')
// { foo: 'x' } → hasData false
```

- [ ] **Step 3:** `cd packages/dc && bunx vitest run src/model` → FAIL (moduli assenti).
- [ ] **Step 4:** porta i moduli (import `@shared/…` → relativi `./types.ts`, ecc.; adatta ai tipi stretti), scrivi `readDoveConvieneExport`, crea il barrel; `bun install` dalla root.
- [ ] **Step 5:** `bunx vitest run src/model` → PASS; `bun run typecheck && bun run lint` dalla root → ok.
- [ ] **Step 6: Commit** — `feat(dc): modello di Volantini e lettura dei dati di dove-conviene`

---

### Task 3: `@rc/dc/server` — coda verso dc, sessione, località, volantini vicini e pagine

**Files:**
- Create in `packages/dc/src/server/`: `config.ts`, `http.ts`, `ttl-cache.ts`, `session.ts`, `places.ts`, `nearby.ts`, `flyers.ts`, `index.ts`; `__fixtures__/{flyer,nearby-category,retailer}.html` (copiati)
- Create: `packages/dc/scripts/update-fixtures.ts` (da `scripts/update-fixtures.ts`, `Bun.write` → `writeFile`), script `"fixtures:update"` in `packages/dc/package.json`
- Test (portati): `http.test.ts`, `http-queue.test.ts`, `ttl-cache.test.ts`, `session.test.ts`, `places.test.ts`, `scrapers.test.ts` (le parti di `flyers`/`nearby`)

**Interfaces:**
- Produces: `fetchWithRetry`, `fetchHtml`, `dcPacing`, `HttpError`, `BROWSER_HEADERS`, `sleep`, `normalize`, `collapseSpaces`, `absoluteUrl`, `ttlCache`, `openPlaceSession`, `PlaceSession`, `searchPlaces(q): Promise<PlaceSuggestion[]>`, `reversePlace(lat, lng): Promise<Place | null>`, `getNearbyFlyers(place, category): Promise<Flyer[]>` (con le sue cache di un'ora, come oggi), `parseFlyerCards`, `normalizeQueries`, `NormalizedQuery`.
- Produces (cambia rispetto a oggi, perché la cache dei volantini passa al DB):

```ts
/** Una pagina di volantino: tutti i prodotti e la scadenza. */
export interface FlyerPage { products: Product[]; validUntil: string | null }
export function parseFlyerPage(html: string): FlyerPage;
/** Scarica e legge una pagina (nessuna cache: la tiene l'API). */
export function fetchFlyerPage(url: string): Promise<FlyerPage>;
/** I prodotti che rispondono alle ricerche, con `query` = etichetta cercata. */
export function filterProducts(page: FlyerPage, queries: NormalizedQuery[]): FlyerPage;
/** `promise`, o un rifiuto appena `signal` viene annullato. */
export function untilAborted<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T>;
```

`flyerPages` (la `ttlCache` di `flyers.ts`) e `getFlyerData` spariscono. User-agent di Photon: `risparmio-casa (personal project)`.

- [ ] **Step 1:** copia i test elencati e le fixture; import `bun:test` → `vitest`, `Bun.file(x).text()` → `readFileSync(new URL(x, import.meta.url), 'utf8')`. I casi di `parseFlyerData` diventano `filterProducts(parseFlyerPage(html), queries)` con gli stessi risultati attesi.
- [ ] **Step 2:** `cd packages/dc && bunx vitest run src/server` → FAIL (moduli assenti).
- [ ] **Step 3:** porta i moduli; `index.ts` esporta l'elenco sopra.
- [ ] **Step 4:** `bunx vitest run src/server` → PASS (nessuna richiesta di rete: i test sostituiscono `fetch`); typecheck e lint ok.
- [ ] **Step 5: Commit** — `feat(dc): coda verso dc, sessione, località e pagine dei volantini`

---

### Task 4: `@rc/dc/server` — stream di ricerca e costruzione dell'elenco insegne

**Files:**
- Create in `packages/dc/src/server/`: `scrape.ts`, `catalog.ts`, `catalog-rules.ts`
- Test (portati): `scrape.test.ts`, `catalog.test.ts`, `catalog-build.test.ts`; nuovo: `catalog-rules.test.ts`

**Interfaces:**
- Consumes: `getNearbyFlyers`, `filterProducts`, `normalizeQueries`, `FlyerPage` (Task 3).
- Produces:

```ts
export interface ScrapeDeps {
  nearbyFlyers: (place: Place, category: Category) => Promise<Flyer[]>;
  /** La pagina intera di un volantino (l'API la prende dal DB o da dc). */
  flyerPage: (flyer: Flyer, signal?: AbortSignal) => Promise<FlyerPage>;
}
export function scrapeFlyersStream(
  place: Place, retailers: Flyer[], products: ProductQuery[],
  deps: ScrapeDeps, signal?: AbortSignal,
): AsyncGenerator<ScrapeMessage>;
```

Stesso comportamento di oggi; il filtro per prodotti (`filterProducts`) si applica dentro lo stream alla pagina ricevuta.
- Produces (`catalog.ts`, come oggi): `SITEMAPS`, `CatalogEntry`, `BuildState`, `logoUrl`, `retailerPages`, `parseRetailerPage`, `countStoreLinks`, `buildCatalog(options)`; `fetchSitemap` usa `gunzipSync` di `node:zlib`.
- Produces (`catalog-rules.ts`, regole tolte da `catalog-store.ts`):

```ts
export const CATALOG_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
export const CATALOG_MAX_RESUME_AGE = 2 * 24 * 60 * 60 * 1000;
export const CATALOG_MIN_KEEP = 0.8;
export class RejectedList extends Error {}
export function toRetailers(entries: CatalogEntry[]): Retailer[];
/** Le voci se l'elenco nuovo è affidabile; altrimenti lancia RejectedList (messaggi di oggi). */
export function acceptList(entries: CatalogEntry[], currentCount: number): CatalogEntry[];
export const isStale = (updatedAt: string | null, now: number): boolean;
export const isResumable = (state: BuildState, now: number): boolean;
```

- [ ] **Step 1:** copia i tre test (in `scrape.test.ts` i fake passano `flyerPage` che restituisce la pagina intera); scrivi `catalog-rules.test.ts` con i casi di `catalog-store.test.ts` che riguardano solo le regole:

```ts
it("un elenco nuovo molto più corto non sostituisce l'attuale")   // acceptList(79 voci, 100) lancia RejectedList
it('le insegne di categorie sconosciute contano come mancanti')     // 100 voci di cui 30 con categoria ignota, current 100 → lancia
it('un elenco simile lo sostituisce')                              // acceptList(85 voci, 100) → stesse voci
it('una prima costruzione senza insegne è un errore')              // acceptList([], 0) lancia
it('un parziale recente si riprende, uno vecchio no')              // isResumable a 1 giorno true, a 3 giorni false
it('elenco vecchio: più di 7 giorni o mai costruito')              // isStale(null) true, 6 giorni false, 8 giorni true
```

- [ ] **Step 2:** `bunx vitest run src/server` → FAIL.
- [ ] **Step 3:** porta `scrape.ts` e `catalog.ts`, scrivi `catalog-rules.ts`.
- [ ] **Step 4:** `bunx vitest run` (tutto `@rc/dc`) → PASS; typecheck e lint ok.
- [ ] **Step 5: Commit** — `feat(dc): stream di ricerca e costruzione dell'elenco insegne`

---

### Task 5: API — elenco insegne nel DB e script d'importazione

**Files:**
- Create: `services/api/src/modules/volantini/catalog-store.ts`, `scripts/volantini-insegne.ts`
- Modify: `services/api/package.json` (dep `@rc/dc`), root `package.json` (script `"volantini:insegne": "bun --env-file=.env run scripts/volantini-insegne.ts"`)
- Test: `services/api/src/modules/volantini/catalog-store.test.ts`

**Interfaces:**
- Consumes: `buildCatalog`, `BuildState`, `CatalogEntry`, `acceptList`, `toRetailers`, `isStale`, `isResumable`, `RejectedList` (Task 4); tabelle `volantiniRetailers`, `volantiniCatalogState` (Task 1).
- Produces:

```ts
export interface CatalogStore {
  getCatalog(): Promise<Retailer[]>;
  /** updatedAt e count dal DB; building/progress in memoria; error = ultimo errore (anche salvato). */
  getStatus(): Promise<CatalogStatus>;
  /** Avvia una costruzione in background se non ce n'è una in corso. */
  update(): Promise<CatalogStatus>;
  /** Se l'elenco è vecchio lo aggiorna, poi ricontrolla ogni 6 ore. Ritorna lo stop dei timer. */
  startAutoUpdate(): () => void;
  /** Carica un elenco da file; 'older' se quello nel DB è più recente. */
  importList(entries: CatalogEntry[], updatedAt: string): Promise<'imported' | 'older'>;
}
export function createCatalogStore(
  db: Database, build?: typeof buildCatalog, now?: () => number,
): CatalogStore;
```

Comportamento di `catalog-store.ts` di dove-conviene, con file → DB: `retailers.json` → `volantini_retailers` + `updated_at`; `retailers.partial.json` → `partial` (scritto a ogni checkpoint, letto all'avvio di una costruzione se `isResumable`, azzerato quando l'elenco si salva o viene scartato con `RejectedList`). Il salvataggio di un elenco cancella e reinserisce le righe **in una transazione** e aggiorna `updated_at`.

- [ ] **Step 1:** test (dentro `describeWithTestDb`, `resetCommonTables` in `beforeEach`, `build` finto):

```ts
it("un elenco nuovo molto più corto non sostituisce l'attuale")  // DB con 100, build ne dà 50 → getCatalog() 100, getStatus().error contiene 'tengo quello attuale'
it('un elenco simile lo sostituisce')                            // 100 → 90 voci: getCatalog() 90, updatedAt cambia
it('riprende dopo un riavvio il parziale salvato nel DB')        // primo store: build chiama onCheckpoint(stato) e poi lancia; nuovo store sullo stesso DB: update() → build riceve resume con quello stato
it('un parziale più vecchio di 2 giorni riparte da zero')        // partial con startedAt di 3 giorni fa → build riceve resume null
it("se il salvataggio fallisce a metà l'elenco vecchio resta")   // voci con slug duplicato → errore, getCatalog() resta quello di prima
it("importList: un file più vecchio dell'elenco nel DB non lo sostituisce") // → 'older'
it('una costruzione alla volta')                                 // due update() di fila → build chiamato una volta
```

- [ ] **Step 2:** `cd services/api && TEST_DATABASE_URL=… bunx vitest run src/modules/volantini/catalog-store.test.ts` → FAIL.
- [ ] **Step 3:** implementa `createCatalogStore`.
- [ ] **Step 4:** rilancia → PASS.
- [ ] **Step 5:** `scripts/volantini-insegne.ts <percorso di retailers.json>` (argomento obbligatorio; senza, stampa l'uso ed esce con 1): legge `{ version: 1, updatedAt, retailers }`, chiama `importList`, stampa "Caricate N insegne (aggiornate il …)" oppure "Nel DB c'è già un elenco più recente: niente da fare".
- [ ] **Step 6:** prova a mano sul DB di sviluppo: `bun run volantini:insegne "/home/giacomo/Workspace/Giacomo Rossi/dove-conviene-scraper/data/retailers.json"` → circa 950 insegne caricate.
- [ ] **Step 7: Commit** — `feat(volantini): elenco insegne nel DB, importabile da dove-conviene`

---

### Task 6: API — volantini salvati nel DB e pulizia

**Files:**
- Create: `services/api/src/modules/volantini/flyer-store.ts`
- Test: `services/api/src/modules/volantini/flyer-store.test.ts`

**Interfaces:**
- Consumes: `fetchFlyerPage`, `untilAborted`, `FlyerPage` (Task 3); tabelle `volantiniFlyers`, `volantiniFlyerProducts`.
- Produces:

```ts
export const FLYER_KEEP_DAYS = 7;
export interface FlyerStore {
  /** Dal DB (e "usato ora"), altrimenti da dc: salvato con tutti i prodotti se ne ha. */
  flyerPage(flyer: Flyer, signal?: AbortSignal): Promise<FlyerPage>;
  /** Cancella i volantini non usati da più di FLYER_KEEP_DAYS giorni; ritorna quanti. */
  deleteUnused(): Promise<number>;
}
export function createFlyerStore(
  db: Database, fetchPage?: (url: string) => Promise<FlyerPage>, now?: () => Date,
): FlyerStore;
```

Download condivisi: una mappa in memoria `url → Promise<FlyerPage>` finché il download è in corso; il chiamante aspetta con `untilAborted` (chi annulla smette di aspettare, il download continua per gli altri). Inserimento con `onConflictDoNothing` su `url`. Volantino senza `url` → `{ products: [], validUntil: null }` senza toccare dc. Prodotti salvati in ordine (`position`).

- [ ] **Step 1:** test (`describeWithTestDb`, `resetCommonTables`, `fetchPage` finto che conta le chiamate):

```ts
it('lo stesso volantino cercato di nuovo non si riscarica')           // 2 chiamate in sequenza → fetchPage 1 volta, stessi prodotti
it('due ricerche contemporanee dello stesso volantino nuovo: un download, una riga') // Promise.all di 2 → fetchPage 1, 1 riga in volantini_flyers
it("una ricerca annullata non fa fallire l'altra sullo stesso volantino") // A annullata durante il download → A rifiuta, B riceve la pagina
it('si salvano tutti i prodotti, nell’ordine della pagina')           // pagina con 3 prodotti → 3 righe position 0,1,2
it('un volantino letto senza prodotti non si salva')                 // pagina vuota → 0 righe; la volta dopo fetchPage richiamato
it('rileggerlo dal DB aggiorna "usato l’ultima volta"')              // now avanza di 3 giorni → last_used_at = nuovo now
it('la pulizia cancella i volantini non usati da più di 7 giorni')   // uno usato 8 giorni fa, uno 6 → deleteUnused() 1, resta quello di 6
```

- [ ] **Step 2:** `TEST_DATABASE_URL=… bunx vitest run src/modules/volantini/flyer-store.test.ts` → FAIL.
- [ ] **Step 3:** implementa `createFlyerStore`.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** — `feat(volantini): volantini salvati nel DB, cancellati dopo 7 giorni`

---

### Task 7: API — route di località, insegne e ricerca

**Files:**
- Create: `services/api/src/modules/volantini/schemas.ts`, `services/api/src/modules/volantini/deps.ts`, `services/api/src/modules/volantini/router.ts`
- Modify: `services/api/src/app.ts` (`createApp(options?: { volantini?: () => VolantiniDeps })`, `app.use('/api/volantini/*', localUser())`, `app.route('/api/volantini', volantiniRouter(...))`)
- Test: `services/api/src/modules/volantini/router.search.test.ts`, `services/api/src/modules/volantini/router.catalog.test.ts`

**Interfaces:**
- Consumes: `CatalogStore` (Task 5), `FlyerStore` (Task 6), `scrapeFlyersStream`, `getNearbyFlyers`, `searchPlaces`, `reversePlace` (Task 3/4).
- Produces (`deps.ts`):

```ts
export interface VolantiniDeps {
  catalog: CatalogStore;
  flyers: FlyerStore;
  searchPlaces: (q: string) => Promise<PlaceSuggestion[]>;
  reversePlace: (lat: number, lng: number) => Promise<Place | null>;
  /** Lo stream di ricerca; di default scrapeFlyersStream con getNearbyFlyers e flyers.flyerPage. */
  search: (req: { place: Place; retailers: Flyer[]; products: ProductQuery[] }, signal: AbortSignal) => AsyncGenerator<ScrapeMessage>;
}
/** Istanze uniche del processo, create alla prima chiamata con getDb(). */
export const defaultVolantiniDeps: () => VolantiniDeps;
```

- Produces (`router.ts`): `volantiniRouter(getDeps: () => VolantiniDeps = defaultVolantiniDeps): OpenAPIHono<UserContext>`; le dipendenze si leggono **dentro** gli handler (lo script dell'OpenAPI non apre il DB). Route (JSON via `createRoute` + zod, schemi con nomi `Volantini*` in `schemas.ts`; errori `{ code, message }` come il resto dell'API):

| Metodo e path | Risposta |
|---|---|
| `GET /places?q=` | 200 `PlaceSuggestion[]`; 502 se Photon fallisce |
| `GET /places/reverse?lat=&lng=` | 200 `Place`; 400 senza lat/lng numerici; 404 nessun luogo; 502 |
| `GET /retailers` | 200 `Retailer[]` |
| `GET /retailers/status` | 200 `CatalogStatus` |
| `POST /retailers/update` | 200 `CatalogStatus` |
| `POST /search` (fuori da OpenAPI) | 200 `application/x-ndjson`, una `ScrapeMessage` per riga; header `cache-control: no-cache`, `x-accel-buffering: no`; 400 corpo non valido (`place` con lat/lng finiti, `flyers` lista di oggetti con `name` stringa, `products` lista di `{ name, maxPrice? }` con prezzo finito) |
| `POST /search/cancel` (fuori da OpenAPI) | 204 sempre; corpo `{"searchId":"…"}` letto come testo, sia `text/plain` sia `application/json` |

Ricerca: un `AbortController` per ricerca, annullato da (a) `c.req.raw.signal` (disconnessione del client su `@hono/node-server`), (b) `stream.onAbort` dello helper `stream` di `hono/streaming`, (c) un'altra ricerca con lo stesso `searchId`, (d) `/search/cancel`. Mappa `searchId → AbortController` dentro il router, come in `app.ts` di dove-conviene. Un errore del generatore diventa la riga `{ "error": "…" }`.
- Middleware del router: richieste non-GET con `sec-fetch-site: cross-site` → 403 `{ code: 403, message: 'Richiesta da un altro sito' }`.

- [ ] **Step 1:** test della ricerca (`router.search.test.ts`, senza DB: `VolantiniDeps` finte; server vero con `serve({ fetch: app.fetch, port: 0, hostname: '127.0.0.1' })` di `@hono/node-server`; l'app di test monta il router dopo un middleware che imposta `userId`, come `dispensa/router.test.ts`), portati da `server/app.test.ts`:

```ts
it('JSON malformato: errore JSON corto, senza stack')                 // 400, corpo JSON, nessun " at "
it('insegne e prodotti devono essere liste; prezzi numeri')            // 400 per ciascun corpo sbagliato di oggi
it('rifiutata se la manda un altro sito')                              // sec-fetch-site: cross-site → 403
it('un client che resta connesso riceve tutta la ricerca')             // generatore di 30 righe → 30 righe NDJSON
it('la ricerca si ferma se il client si disconnette')                  // fetch con AbortController, abort dopo 2 righe → il finally del generatore gira, prodotte < 30
it('la ricerca si ferma quando la pagina la annulla (text/plain)')     // POST /search/cancel con content-type text/plain e sec-fetch-site: same-site → 204, finally gira
```

- [ ] **Step 2:** test delle insegne e località (`router.catalog.test.ts`, deps finte): `GET /retailers` restituisce l'elenco finto; `POST /retailers/update` con `cross-site` → 403; `GET /places/reverse?lat=x` → 400; `searchPlaces` che lancia → 502.
- [ ] **Step 3:** `cd services/api && bunx vitest run src/modules/volantini/router.search.test.ts src/modules/volantini/router.catalog.test.ts` → FAIL.
- [ ] **Step 4:** implementa `schemas.ts`, `deps.ts`, `router.ts`; monta in `app.ts`.
- [ ] **Step 5:** → PASS; `bunx vitest run` (tutta l'API, con `TEST_DATABASE_URL` e `DATABASE_URL`) → PASS; typecheck e lint ok.
- [ ] **Step 6: Commit** — `feat(volantini): API di località, insegne e ricerca in streaming`

---

### Task 8: API — preset, lista e impostazioni dell'utente

**Files:**
- Create: `services/api/src/modules/volantini/user-data.ts`
- Modify: `services/api/src/modules/volantini/router.ts`, `schemas.ts`; `services/api/src/app.ts` (CORS: `allowMethods` + `'PUT'`)
- Test: `services/api/src/modules/volantini/user-data.test.ts`

**Interfaces:**
- Produces (`user-data.ts`, conversione ms ↔ `Date` qui dentro):

```ts
export interface VolantiniState {
  presets: Preset[]; activePresetId: string | null; place: Place | null; shoppingList: ShoppingItem[];
}
export function loadState(db: Database, userId: string): Promise<VolantiniState>;
export function savePresets(db: Database, userId: string, presets: Preset[]): Promise<void>;          // sostituisce tutti, in transazione
export function saveSettings(db: Database, userId: string, s: { activePresetId: string | null; place: Place | null }): Promise<void>; // upsert
export function saveShoppingList(db: Database, userId: string, items: ShoppingItem[]): Promise<void>; // sostituisce tutte, position = indice
/** Nessun preset, nessun prodotto in lista, nessuna località salvata. */
export function isEmpty(db: Database, userId: string): Promise<boolean>;
```

- Produces (route, schemi OpenAPI `VolantiniState`, `VolantiniPreset`, `VolantiniShoppingItem`, `VolantiniPlace`, `VolantiniSettings`): `GET /state` → 200 `VolantiniState`; `PUT /presets` `{ presets }` → 204; `PUT /settings` `{ activePresetId, place }` → 204; `PUT /shopping-list` `{ items }` → 204; 400 su corpo non valido. Salvare per intero (invece di route per singola modifica) lascia identiche le funzioni pure di dove-conviene: il client manda quello che oggi scriveva in `localStorage`.

- [ ] **Step 1:** test (`describeWithTestDb`, due utenti con `newTestUser`, router montato con `userId` da header come nella Dispensa):

```ts
it('un utente nuovo ha uno stato vuoto')                         // GET /state → { presets: [], activePresetId: null, place: null, shoppingList: [] }
it('preset, impostazioni e lista salvati si rileggono uguali')   // PUT dei tre, GET /state → deep equal (createdAt/addedAt in ms)
it("l'ordine della lista resta quello salvato")                  // 3 voci → stesso ordine
it("salvare di nuovo sostituisce, non aggiunge")                 // PUT 2 preset poi 1 → GET 1
it("i dati di un utente non si vedono dall'altro")               // alice salva, bob GET /state vuoto
it('rifiuta un preset senza id')                                 // 400
it('isEmpty: vero solo senza preset, lista e località')
```

- [ ] **Step 2:** `TEST_DATABASE_URL=… bunx vitest run src/modules/volantini/user-data.test.ts` → FAIL.
- [ ] **Step 3:** implementa `user-data.ts` e le route; aggiungi `'PUT'` alla CORS.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** — `feat(volantini): preset, lista della spesa e località salvati nel DB`

---

### Task 9: API — importazione dei dati di dove-conviene

**Files:**
- Modify: `services/api/src/modules/volantini/user-data.ts` (`importData`), `router.ts`, `schemas.ts`
- Test: `services/api/src/modules/volantini/import.test.ts`

**Interfaces:**
- Consumes: `readDoveConvieneExport` (Task 2), `isEmpty`/salvataggi (Task 8), `CatalogStore.getCatalog` (Task 5).
- Produces:

```ts
export interface ImportSummary {
  presets: { name: string; retailers: number; products: number }[];
  activePreset: string | null;     // nome
  shoppingItems: number;
  place: string | null;            // placeLabel
  unresolved: { preset: string; names: string[] }[];
  canImport: boolean;
  /** Perché no: "Volantini ha già dei dati…", "Carica prima l'elenco insegne…". */
  reason: string | null;
}
export function importData(db: Database, userId: string, data: DoveConvieneData): Promise<void>; // tutto in una transazione
```

Route (schema OpenAPI `VolantiniImportSummary`): `POST /import/preview` `{ text }` → 200 `ImportSummary`; `POST /import` `{ text }` → 201 `ImportSummary`, 409 se non si può (stesso `reason` come `message`), 400 se `text` non è un oggetto JSON con almeno una chiave `dove-conviene:*` ("Non riconosco questi dati: incolla quello che ha copiato il comando"). Il controllo "vuoto" si ripete dentro la transazione dell'importazione.

- [ ] **Step 1:** test (`describeWithTestDb`; elenco insegne finto con Conad):

```ts
it('anteprima: conta preset, lista e località senza salvare niente')  // preview → presets 2, shoppingItems 3, place 'Rimini - 47921'; GET /state ancora vuoto
it('importa tutto e Volantini mostra gli stessi dati')                 // POST /import → 201; GET /state con 2 preset, attivo giusto, 3 voci, località
it('non importa in un Volantini che ha già dei dati')                  // dopo un PUT /presets → preview canImport false; POST → 409
it('preset vecchi con elenco insegne vuoto: prima le insegne')         // catalogo vuoto + preset con flyers per nome → canImport false, reason con 'elenco insegne'
it('dice quali insegne vecchie andranno perse')                        // unresolved [{ preset, names: ['Sconosciuta'] }], canImport true
it('testo illeggibile o senza chiavi dove-conviene: 400')              // 'ciao' e '{"a":"b"}' → 400
```

- [ ] **Step 2:** `TEST_DATABASE_URL=… bunx vitest run src/modules/volantini/import.test.ts` → FAIL.
- [ ] **Step 3:** implementa.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** — `feat(volantini): importazione dei dati di dove-conviene`

---

### Task 10: API — lavori in background, ascolto locale, client tipizzato

**Files:**
- Create: `services/api/src/modules/volantini/jobs.ts`
- Modify: `services/api/src/dev.ts`, `apps/web/playwright.config.ts` (env dell'`apiServer`: `VOLANTINI_JOBS: 'off'`), `.env.example` (`API_HOST`, `VOLANTINI_JOBS` commentati), `turbo.json` (`API_HOST`, `VOLANTINI_JOBS` in `globalPassThroughEnv`)
- Regenerate: `services/api/openapi.json`, `packages/api-client/src/schema.gen.ts`
- Test: `services/api/src/modules/volantini/jobs.test.ts`, `services/api/src/app.test.ts` (un caso)

**Interfaces:**
- Produces:

```ts
export const JOBS_INTERVAL = 6 * 60 * 60 * 1000;
/** Aggiornamento elenco + pulizia volantini, subito e ogni 6 ore. null se VOLANTINI_JOBS=off. */
export function startVolantiniJobs(opts: {
  env: Record<string, string | undefined>;
  catalog: Pick<CatalogStore, 'startAutoUpdate'>;
  flyers: Pick<FlyerStore, 'deleteUnused'>;
}): (() => void) | null;
```

- `dev.ts`: `serve({ fetch: createApp().fetch, port, hostname: process.env.API_HOST ?? '127.0.0.1' })` (verificare con Context7 il nome dell'opzione in `@hono/node-server`) e `startVolantiniJobs({ env: process.env, ...defaultVolantiniDeps() })`.

- [ ] **Step 1:** test:

```ts
it('con VOLANTINI_JOBS=off non parte niente')       // → null; startAutoUpdate e deleteUnused mai chiamati
it("altrimenti aggiorna l'elenco e pulisce subito")  // → funzione; startAutoUpdate 1 volta, deleteUnused 1 volta
// app.test.ts:
it('createApp non avvia lavori né richieste a dc')   // fetch globale finto che lancia se chiamato; createApp() + GET /api/health → 200, fetch mai chiamato
```

- [ ] **Step 2:** `bunx vitest run src/modules/volantini/jobs.test.ts src/app.test.ts` → FAIL.
- [ ] **Step 3:** implementa `jobs.ts`, aggiorna `dev.ts`, `playwright.config.ts`, `.env.example`, `turbo.json`.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5:** `cd services/api && bun run build`; `cd packages/api-client && bun run generate`; `bun run typecheck` dalla root → ok.
- [ ] **Step 6:** prova a mano: `bun dev`, `curl -s localhost:4101/api/volantini/retailers/status` → `count` ≈ 950, `building: false` (elenco caricato nel Task 5 e recente). Se l'elenco importato ha più di 7 giorni parte l'aggiornamento: è il comportamento previsto, **ma dove-conviene deve essere spento** (due code verso dc).
- [ ] **Step 7: Commit** — `feat(volantini): lavori in background solo dal server locale`

---

### Task 11: Web — sotto-app Volantini: voce, tema, primitivi UI, layout

**Files:**
- Modify: `apps/web/src/apps.ts` (slug/ThemeKey `volantini`, `THEME_KEYS`, voce `{ slug: 'volantini', path: '/volantini', theme: 'volantini', tier: 'premium', mascot: Newspaper }`), `packages/ui/src/styles/themes.css` (`.theme-volantini` + `.dark .theme-volantini`, corallo: tonalità oklch 30, stessa struttura delle altre), `packages/i18n/src/locales/it/common.json` (`subapps.volantini.title` "Volantini", `.description` "Cerca i prodotti nei volantini dei negozi vicini, salva preset e lista della spesa.")
- Create (CLI `cd packages/ui && bunx shadcn add badge empty item popover spinner`): primitivi in `components/ui/` + wrapper `components/{badge,empty,item,popover,spinner}.tsx`
- Create: `apps/web/src/routes/volantini/route.tsx` (layout), `apps/web/src/routes/volantini/index.tsx`, `preset.tsx`, `lista.tsx` (pagine vuote per ora), `apps/web/src/features/volantini/components/VolantiniNav.tsx`
- Modify: `apps/web/package.json` (dep `@rc/dc`)
- Test: `apps/web/src/apps.test.ts` (nuovo)

**Interfaces:**
- Produces: `VolantiniNav({ toBuy }: { toBuy: number })` — link "Risultati" (`/volantini`), "Preset" (`/volantini/preset`), "Lista della spesa" (`/volantini/lista`) con il numero da comprare, come le schede della `Topbar` di dove-conviene; `head()` di ogni pagina con `robots: noindex` come la Dispensa.

- [ ] **Step 1:** test:

```ts
it('le pagine di Volantini hanno il tema volantini')  // themeForPath('/volantini') e ('/volantini/lista') → 'volantini'
it('Volantini è tra le app, premium')                  // appBySlug('volantini').tier → 'premium'
```

- [ ] **Step 2:** `cd apps/web && bunx vitest run src/apps.test.ts` → FAIL.
- [ ] **Step 3:** voce in `APPS`, tema, i18n, primitivi + wrapper, layout con titolo "Volantini" e `VolantiniNav` (per ora `toBuy` 0), pagine vuote; `bun run --cwd apps/web codegen` (rigenera `routeTree.gen.ts`). Accordion e dropdown-menu, citati nella spec, non servono: nessun componente portato li importa.
- [ ] **Step 4:** → PASS; typecheck, lint, `bun run build` → ok; la home mostra la card Volantini.
- [ ] **Step 5: Commit** — `feat(volantini): sotto-app nel sito, tema corallo e primitivi UI`

---

### Task 12: Web — dati di Volantini: librerie, salvataggi, provider, ricerca

**Files:**
- Create in `apps/web/src/features/volantini/lib/` (portati da `src/lib/` di dove-conviene, con i loro test): `results.ts`, `retailerFilter.ts`, `products.ts`, `retailers.ts`, `search.ts` + `*.test.ts`
- Create: `saver.ts` + `saver.test.ts`, `api.ts`, `useSearch.ts`, `useCatalog.ts`, `useVolantini.tsx`
- Modify: `apps/web/src/lib/api.ts` (esporta `apiBaseUrl`)

**Interfaces:**
- Produces (`saver.ts`):

```ts
export interface SaveState { saving: boolean; error: string | null }
/** Salvataggi in ordine: uno alla volta; mentre uno è in corso tiene solo l'ultimo valore. */
export function createSaver<T>(
  save: (value: T) => Promise<void>, onState: (s: SaveState) => void,
): { push(value: T): void };
```

- Produces (`api.ts`): `searchUrl()` e `cancelSearch(searchId: string): void` — `navigator.sendBeacon(url, new Blob([JSON.stringify({ searchId })], { type: 'text/plain' }))`, altrimenti `fetch` `keepalive` `text/plain` (niente preflight CORS).
- Produces (`useSearch.ts`): come quello di dove-conviene (`start(request)`, `cancel`, `reset`, `id`, stato di `SearchState`), con `fetch(searchUrl())` e `cancelSearch`.
- Produces (`useCatalog.ts`): `CatalogState` di oggi (`status`, `retailers`, `bySlug`, `update`, `error`, `retry`) letto con `makeApiClient()`.
- Produces (`useVolantini.tsx`): `VolantiniProvider` (nel layout) e `useVolantini()`:

```ts
type Volantini = {
  ready: boolean; loadError: string | null; save: SaveState;
  catalog: CatalogState;
  presets: Preset[]; active: Preset | null; activeId: string | null;
  selectPreset(id: string): void; createPreset(d: PresetDraft): Preset; updatePreset(id: string, d: PresetDraft): void; removePreset(id: string): void;
  shopping: { items: ShoppingItem[]; toBuy: number; has(r: RowData): boolean; toggle(r: RowData): void; setPurchased(key: string, v: boolean): void; remove(key: string): void; removePurchased(retailer: string | null): void; removeExpired(retailer: string | null): void };
  place: Place; setPlace(p: Place): void;
  search: ReturnType<typeof useSearch>; searchBlocker: string | null; startSearch(): void;
  editor: { openCreate(): void; openEdit(id: string): void; openDuplicate(id: string): void; requestDelete(id: string): void };
};
```

Logica di `App.tsx`, `usePresets.ts`, `useShoppingList.ts` di dove-conviene, con questa differenza: lo stato iniziale arriva da `GET /api/volantini/state` (finché non arriva, `ready: false` e niente si salva); **dopo** il caricamento ogni cambiamento di preset, lista o impostazioni passa al suo `createSaver` (`PUT /presets`, `/shopping-list`, `/settings`); i valori appena caricati non si salvano. `place` null dal server → `DEFAULT_PLACE`, senza salvarlo. Cambiare località o preset azzera la ricerca, come oggi. La ricerca vive nel provider: sopravvive al cambio di pagina.

- [ ] **Step 1:** copia i test portati (`bun:test` → `vitest`) e scrivi `saver.test.ts`:

```ts
it('manda i salvataggi in ordine, saltando quelli superati')
// save lento; push(1), push(2), push(3) mentre 1 è in corso → save chiamato con 1 poi 3
it('segnala un salvataggio fallito e lo pulisce al successivo riuscito')
// save che rifiuta una volta → onState { saving: false, error: 'Non salvato: …' }; push successivo ok → error null
it('senza push non salva niente')  // createSaver e nessun push → save mai chiamato
```

- [ ] **Step 2:** `cd apps/web && bunx vitest run src/features/volantini` → FAIL.
- [ ] **Step 3:** porta le librerie, scrivi `saver.ts`, `api.ts`, `useSearch.ts`, `useCatalog.ts`, `useVolantini.tsx`; il layout `/volantini` avvolge `<Outlet />` con `VolantiniProvider`, mostra "Caricamento…" finché `!ready`, `loadError` e `save.error` in un riquadro `bg-destructive/10` come la Dispensa, e passa `toBuy` a `VolantiniNav`.
- [ ] **Step 4:** → PASS; typecheck e lint ok.
- [ ] **Step 5: Commit** — `feat(volantini): dati e ricerca del sito via API`

---

### Task 13: Web — pagina Risultati (+ simulazione dell'API per gli e2e)

**Files:**
- Create in `apps/web/src/features/volantini/components/` (portati da `src/components/` di dove-conviene, con `@rc/ui` e `@rc/dc/model`): `LocationPicker.tsx`, `PresetSelect.tsx`, `PresetSummary.tsx`, `RetailerLogos.tsx`, `ResultsView.tsx`, `ResultsSummary.tsx`, `ResultsByProduct.tsx`, `FlyerStrip.tsx`, `CartButton.tsx`
- Modify: `apps/web/src/routes/volantini/index.tsx`, `route.tsx` (località nell'intestazione: `LocationPicker` accanto al titolo)
- Create: `apps/web/e2e/volantini-mock.ts`, `apps/web/e2e/volantini.spec.ts`

**Interfaces:**
- Consumes: `useVolantini()` (Task 12).
- `LocationPicker` chiama `GET /api/volantini/places` e `/places/reverse` con `makeApiClient()`.
- Produces (`volantini-mock.ts`, per gli e2e: nessun DB, nessun dc):

```ts
// Tipi: Schemas['VolantiniState'], Schemas['VolantiniImportSummary'] da @rc/api-client; ScrapeMessage da @rc/dc/model.
export type Mock = { puts: { path: string; body: unknown }[]; posts: { path: string; body: unknown }[] };
/** Intercetta nel browser ogni richiesta a ** /api/volantini/** con dati fissi. */
export function mockVolantiniApi(page: Page, opts?: {
  state?: Partial<VolantiniState>; search?: ScrapeMessage[]; importSummary?: ImportSummary;
  /** I PUT rispondono 500 (API in errore). */
  failPuts?: boolean;
}): Promise<Mock>;
```

Dati fissi: insegne Conad (`conad`, Iper e super) e Lidl (`lidl`, Discount), stato `{ status: updatedAt recente, count 2, building: false }`; stato utente di default con il preset "Spesa" (Conad + Lidl, prodotti "latte" e "pasta") attivo e località Rimini; ricerca di default: `{ total: 2 }`, volantino Conad con "Latte intero 1 l" a 1.19 (query "latte"), volantino Lidl con "Pasta penne" a 0.89 (query "pasta"). I `PUT` rispondono 204 e finiscono in `puts`.

- [ ] **Step 1:** e2e (`volantini.spec.ts`). A differenza di quelli della Dispensa non sono opt-in: l'API è tutta simulata nel browser, quindi non servono DB né dc e girano anche in CI.

```ts
test('apre Volantini senza salvare nulla')
// goto /volantini → si vede il preset "Spesa"; attesa 1 s; expect(mock.puts).toHaveLength(0)
test('cerca e mostra i risultati per prodotto')
// avvia la ricerca → riepilogo col prezzo più basso "€ 1,19" per latte e "€ 0,89" per pasta;
// i gruppi "latte" e "pasta"; "Volantini letti" 2 di 2
test('aggiunge un prodotto alla lista della spesa')
// carrello sulla riga del latte → un PUT /api/volantini/shopping-list con 1 voce "Latte intero 1 l";
// il contatore di "Lista della spesa" diventa 1
test('un salvataggio fallito si vede')
// failPuts: true; carrello sulla riga del latte → si vede un messaggio che inizia con "Non salvato"
test('cambiare località azzera i risultati')
// dopo una ricerca, nuova località dal LocationPicker (places finto) → i risultati spariscono; PUT /settings con la località nuova
```

- [ ] **Step 2:** `cd apps/web && bun run build && bunx playwright test e2e/volantini.spec.ts` → FAIL.
- [ ] **Step 3:** porta i componenti e componi la pagina come `ResultsView` di dove-conviene (stessa disposizione e comportamento; nuovo preset e modifica aprono l'editor del Task 14 tramite `editor`, per ora ancora da collegare).
- [ ] **Step 4:** → PASS; `bunx vitest run`, typecheck, lint ok.
- [ ] **Step 5: Commit** — `feat(volantini): pagina dei risultati`

---

### Task 14: Web — pagina Preset ed editor

**Files:**
- Create in `features/volantini/components/` (portati): `PresetsView.tsx`, `PresetEditorDialog.tsx`, `RetailerSelect.tsx`, `ProductsChipsInput.tsx`, `ConfirmDialog.tsx`
- Modify: `apps/web/src/routes/volantini/preset.tsx`, `route.tsx` (l'editor e la conferma di eliminazione vivono nel layout, aperti da `editor.*`), `e2e/volantini.spec.ts`

- [ ] **Step 1:** e2e:

```ts
test('crea un preset e lo rende attivo')
// /volantini/preset → "Nuovo preset"; Nome "Frutta"; insegna Conad; prodotto "mele" → Salva
// → PUT /api/volantini/presets con un preset "Frutta" (retailers ['conad'], products [{ name: 'mele' }]);
// PUT /settings con activePresetId di "Frutta"
test('duplica un preset come "Copia di Spesa"')
test('elimina un preset dopo la conferma')
// "Elimina" → conferma → PUT /presets senza "Spesa"
test('con elenco insegne in preparazione la ricerca dice perché non parte')
// mock status { building: true, count 0 }, retailers [] → messaggio "Elenco delle insegne in preparazione"
```

- [ ] **Step 2:** `bun run build && bunx playwright test e2e/volantini.spec.ts` → FAIL (i nuovi).
- [ ] **Step 3:** porta i componenti, collega `editor` nel layout (come `App.tsx` di dove-conviene: l'editor tiene l'ultimo contenuto mentre si chiude; dopo il salvataggio di un preset nuovo si resta sulla pagina corrente).
- [ ] **Step 4:** → PASS (tutti gli e2e Volantini).
- [ ] **Step 5: Commit** — `feat(volantini): preset ed editor`

---

### Task 15: Web — pagina Lista della spesa

**Files:**
- Create in `features/volantini/components/` (portato): `ShoppingListView.tsx`
- Modify: `apps/web/src/routes/volantini/lista.tsx`, `e2e/volantini.spec.ts`

- [ ] **Step 1:** e2e (mock con `shoppingList` di 3 voci: due Conad di cui una acquistata, una Lidl scaduta ieri):

```ts
test('raggruppa per volantino e segna gli acquistati')
// due gruppi; segna come acquistata la voce da comprare → PUT /shopping-list con purchased true
test('rimuove gli acquistati e gli scaduti')
// "Rimuovi acquistati" → PUT senza la voce acquistata; "Rimuovi scaduti" → PUT senza quella Lidl
test('lista vuota: rimanda ai risultati')
// state shoppingList [] → "La lista della spesa è vuota"; "Vai ai risultati" porta a /volantini
```

- [ ] **Step 2:** `bun run build && bunx playwright test e2e/volantini.spec.ts` → FAIL (i nuovi).
- [ ] **Step 3:** porta `ShoppingListView` e componi la pagina.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** — `feat(volantini): lista della spesa`

---

### Task 16: Web — pagina Importa

**Files:**
- Create: `apps/web/src/features/volantini/components/ImportView.tsx`, `apps/web/src/routes/volantini/importa.tsx`
- Modify: `ResultsView.tsx` (Volantini vuoto: link "Hai già usato dove-conviene? Porta qui i tuoi dati" → `/volantini/importa`), `e2e/volantini.spec.ts`

**Interfaces:**
- Consumes: `POST /api/volantini/import/preview`, `POST /api/volantini/import` (Task 9) con `makeApiClient()`; `useVolantini()` per ricaricare lo stato dopo l'importazione (aggiungi `reload(): Promise<void>` al provider).
- Pagina, nell'ordine della spec: (1) spiegazione + comando da copiare con pulsante "Copia":
  `copy(JSON.stringify(Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith('dove-conviene:')))))`
  da incollare nella console del browser con dove-conviene aperto (http://localhost:5180); (2) area "Incolla qui" + "Controlla" → riepilogo (preset con i nomi, preset attivo, prodotti in lista, località, insegne che andranno perse); se `canImport` è falso, il `reason` al posto del pulsante; (3) "Importa" → dopo il 201 ricarica lo stato e va a `/volantini`.

- [ ] **Step 1:** e2e:

```ts
test('importa i dati di dove-conviene')
// mock state vuoto, importSummary { presets: [{ name: 'Spesa', … }, { name: 'Frutta', … }], shoppingItems: 3, place: 'Rimini - 47921', canImport: true }
// /volantini → link "Porta qui i tuoi dati" → incolla '{"dove-conviene:presets":"[]"}' → "Controlla"
// → si vedono "Spesa", "Frutta", "3 prodotti", "Rimini - 47921"; "Importa" → POST /import; URL /volantini
test("con Volantini già usato spiega perché non si può importare")
// importSummary { canImport: false, reason: 'Volantini ha già dei dati…' } → si vede il reason, nessun pulsante "Importa"
```

- [ ] **Step 2:** `bun run build && bunx playwright test e2e/volantini.spec.ts` → FAIL (i nuovi).
- [ ] **Step 3:** implementa.
- [ ] **Step 4:** → PASS.
- [ ] **Step 5: Commit** — `feat(volantini): pagina per importare i dati di dove-conviene`

---

### Task 17: Documentazione e verifica finale

**Files:**
- Modify: `README.md` (sezione "Volantini": `bun run db:test` per i test; prima dell'uso `bun run volantini:insegne <percorso di retailers.json>`, poi la pagina `/volantini/importa`; non tenere acceso dove-conviene insieme all'API), `CLAUDE.md` (sezione "Sotto-app Volantini": `@rc/dc` con `model`/`server`, modulo API, lavori solo da `dev.ts` e `VOLANTINI_JOBS=off`, test su `TEST_DATABASE_URL`, nessun test verso dc o Photon), `docs/superpowers/specs/2026-12-09-volantini-design.md` (Stato: implementato)

- [ ] **Step 1:** aggiorna i documenti.
- [ ] **Step 2:** verifica completa dalla root: `bun run typecheck`, `bun run lint`, `bun run test` (con `DATABASE_URL` e `TEST_DATABASE_URL`), `bun run build`, `cd apps/web && bunx playwright test` → tutto verde; riporta il conteggio dei test.
- [ ] **Step 3:** prova reale (dove-conviene spento): `bun dev`, apri http://localhost:4100/volantini, importa i dati veri dalla pagina Importa, controlla che preset, lista e località siano quelli di dove-conviene, fai **una** ricerca vera e verifica che una seconda ricerca uguale non rilegga i volantini da dc (log dell'API o righe in `volantini_flyers`).
- [ ] **Step 4: Commit** — `docs: Volantini nel README e in CLAUDE.md`
