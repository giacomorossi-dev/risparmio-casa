# Volantini: solo i volantini della spesa — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** a setting "Leggi solo i volantini della spesa" (default on) that makes the download queue skip pages that are not grocery shopping, and skip the rest of a flyer after 2 such pages in a row, with "Leggi comunque" to read a skipped flyer in full.

**Architecture:** the model writes a context word (SPESA / ALTRO / NESSUNO) as the first line of the same answer that lists the products. `readPage` streams Ollama's answer and stops as soon as that line says ALTRO. The queue applies the 2-in-a-row rule in page order and stores a skipped flyer as `downloaded` with `skipped_from_page`, so search is untouched. The setting lives in `volantini_download_settings` next to the level and is shown on a new site page `/impostazioni`.

**Tech Stack:** Node 26 (erasable TS only in `services/api` and the packages it imports), Hono + zod-openapi, drizzle-kit/Postgres, vitest, React 19 + TanStack Start, `@rc/ui` (Base UI), Playwright.

**Spec:** `docs/superpowers/specs/2026-12-19-volantini-solo-spesa-design.md`

## Global Constraints

- The setting is **on by default** (`only_groceries boolean not null default true`).
- "Spesa" includes food, drinks, detergents and household cleaning, personal hygiene and care, paper, baby products, pet food and pet products. A mixed page counts as spesa.
- Skip the flyer **after 2 non-spesa pages in a row**. "Nessun prodotto" pages neither break nor extend the run.
- **When in doubt, read.** A missing or unreadable first line means spesa.
- UI copy, verbatim from the spec:
  - "Leggi solo i volantini della spesa";
  - "saltato: non è spesa (da pag. N)";
  - "Leggi comunque".
- No test touches dc, Photon or Ollama: use fake deps and a fake `fetch`. Tests that need the DB use `describeWithTestDb`/`testDb()` on `risparmiocasa_test`.
- Apps import UI only from the `@rc/ui/components/<name>` wrappers. Shell strings (header, the settings page) go through `@rc/i18n` (`packages/i18n/src/locales/it/common.json`).
- Writes from the page go through the API. The existing `sec-fetch-site: cross-site → 403` guard applies to them.
- The project's Ollama listens on `http://127.0.0.1:4102` (`OLLAMA_URL`).
- Every task ends with `bun run lint` clean for the files it touched. The last task runs `bun run check`.

## Review Focus

1. **Variations in the context word.** The model writes `Spesa`, `SPESA:`, `**SPESA**`, a leading blank line, or `SPESA` followed by a product on the same line. Expected: still parsed as spesa, and the product is not lost. Pinned in Task 1 (`parseContext` / `parseReply` tests).
2. **The first line split across stream chunks, or no newline at all.** For example, the whole answer is `NESSUNO` followed by `done: true`. Expected: the context is decided correctly, and a reply without a newline is still read to the end. Pinned in Task 2.
3. **The setting changed while a flyer is mid-read.** Expected: it applies from the next page. Turning it off resets the run, and from then on every page is read fully. Pinned in Task 4.
4. **"Leggi comunque" on a flyer that is not skipped, is expired, or is already queued.** Expected: nothing happens. Pinned in Task 3.
5. **Cancel and restart during a "Leggi comunque" re-read.**
   - Expected for Cancel: back to "saltato" (`downloaded`, `skipped_from_page` kept, `read_all` false), while a normal Cancel still goes to `idle`.
   - Expected for a restart (`requeueInterrupted`): `read_all` is kept, so the re-read continues without the check.
   - Pinned in Tasks 3 and 4.

---

### Task 1: Context word in the prompt, reply parser, quality gate

The prompt only changes if the gate passes. If no wording passes, **stop and report to the owner**: do not commit a prompt that fails.

**Files:**
- Modify: `packages/reader/src/lines.ts` (add types and parsers)
- Modify: `packages/reader/src/ollama.ts:8-16` (`PAGE_PROMPT`)
- Test: `packages/reader/src/lines.test.ts`
- Bench (outside the repo, not committed): `~/.cache/dvc-extraction-test/bench-ollama.mjs` (already there: it starts the project's Ollama on 4102 and reads the 23 October pages like the app). Copy it as `bench-context.mjs` and adapt it.

**Interfaces:**
- Produces (`@rc/reader`, from `lines.ts`):
  - `export type PageContext = 'groceries' | 'other' | 'none'`
  - `export function parseContext(firstLine: string): PageContext | null`: `null` when not understood.
  - `export interface PageReading { context: PageContext; products: ReadProduct[] }`
  - `export function parseReply(text: string): PageReading`: the context comes from the first non-empty line; `null` becomes `'groceries'`. Products come from `parseLines(text)`, which already ignores lines without `|`.
  - `PAGE_PROMPT` (updated text, same export).

- [ ] **Step 1: Write the failing tests in `lines.test.ts`**

```ts
it('parseContext: SPESA / ALTRO / NESSUNO, maiuscole, punteggiatura e markdown', () => {
  expect(parseContext('SPESA')).toBe('groceries');
  expect(parseContext('  **Spesa:** ')).toBe('groceries');
  expect(parseContext('ALTRO')).toBe('other');
  expect(parseContext('altro.')).toBe('other');
  expect(parseContext('NESSUNO')).toBe('none');
  expect(parseContext('AIA Polpettine 320 g | 3,99')).toBeNull();
  expect(parseContext('')).toBeNull();
});
it('parseReply: contesto dalla prima riga non vuota, prodotti dalle righe con |', () => {
  expect(parseReply('\nSPESA\nAIA Polpettine 320 g | 3,99\n')).toEqual({
    context: 'groceries',
    products: [{ name: 'AIA Polpettine 320 g', price: 3.99 }],
  });
  expect(parseReply('ALTRO\nLego City | 29,99')).toEqual({
    context: 'other',
    products: [{ name: 'Lego City', price: 29.99 }],
  });
  expect(parseReply('NESSUNO')).toEqual({ context: 'none', products: [] });
});
it('parseReply: prima riga mancante o incomprensibile → spesa, nessun prodotto perso', () => {
  expect(parseReply('AIA Polpettine 320 g | 3,99')).toEqual({
    context: 'groceries',
    products: [{ name: 'AIA Polpettine 320 g', price: 3.99 }],
  });
});
it('parseReply: "SPESA" e un prodotto sulla stessa riga → spesa, il prodotto resta', () => {
  expect(parseReply('SPESA AIA Polpettine 320 g | 3,99').products).toHaveLength(1);
  expect(parseReply('SPESA AIA Polpettine 320 g | 3,99').context).toBe('groceries');
});
```

- [ ] **Step 2: Run them to see them fail**

Run: `cd packages/reader && bunx vitest run src/lines.test.ts`
Expected: FAIL, because `parseContext`/`parseReply` are not exported.

- [ ] **Step 3: Implement `parseContext` and `parseReply` in `lines.ts`**

- `parseContext` looks at the first word of the line: strip `*`, `_`, `#` and spaces, trim punctuation, and compare case-insensitively.
- `parseReply`: when the first non-empty line starts with a context word, remove that word from the line before passing the text to `parseLines`. This way `SPESA AIA Polpettine 320 g | 3,99` gives context `groceries` and the product `AIA Polpettine 320 g`.

- [ ] **Step 4: Run the tests**

Run: `cd packages/reader && bunx vitest run src/lines.test.ts`
Expected: PASS.

- [ ] **Step 5: Write the candidate prompt in `ollama.ts`**

The candidate (adjust the wording in Steps 6–8 if a gate fails):

```
Questa è una pagina di un volantino di un supermercato italiano.
Nella prima riga scrivi SPESA se nella pagina c'è almeno un prodotto da supermercato (cibo, bevande, detersivi e prodotti per la casa, igiene e cura della persona, carta, prodotti per neonati, cibo e prodotti per animali), ALTRO se ci sono solo altri prodotti (giocattoli, regali, addobbi, pentole e oggetti per la casa, tessile, elettronica, abbigliamento), NESSUNO se la pagina non ha prodotti.
Poi elenca TUTTI i prodotti in offerta, uno per riga, in questo formato:
nome del prodotto con marca e formato | prezzo finale
Il prezzo finale è quello da pagare, il più grande ed evidenziato: non il prezzo barrato o "anziché".
Esempio:
SPESA
AIA Polpettine di Suino 320 g | 3,99
Scrivi solo la prima riga e le righe dei prodotti, senza altro testo.
```

- [ ] **Step 6: Gate 1, products on the 23 pages**

Stop `bun run dev` if it is running: the bench starts its own Ollama on 4102. Adapt `bench-context.mjs` so that it:
- imports `PAGE_PROMPT` and `parseReply` from the repo;
- warms up on a page that is not one of the 23 (`it_it_948142/p01`);
- saves `products` and `context` per page in `results2/ctx-<n>/`.

Then run:
- `node ~/.cache/dvc-extraction-test/bench-context.mjs ctx-1 1 1`
- `cd ~/.cache/dvc-extraction-test && bun eval2.ts | grep -E "metodo|ol-np1-c1|ctx-"`

Expected:
- `ctx-1` has "JSON-LD trovati" and "prezzo ok" at most 1 point below `ol-np1-c1` (99% / 99%);
- no page has `context: 'other'`.

Wrap long runs in `systemd-inhibit --what=idle`: an idle suspend in the middle invalidates the timings.

- [ ] **Step 7: Gate 2, no spesa page labelled ALTRO**

Read every page of Conad "Buone Feste" (`it_it_991523`, 25 pages) and Eurospin "SAPORI IN FESTA NATALE" (`it_it_1001695`, 26 pages):
- images: `listPages` + `fetchImage` from `packages/dc/src/server/viewer.ts`, with a 600 ms pause between requests;
- fit: `fitForModel`.

For each page, compare `context` with the products already saved in the dev DB (`volantini_flyer_products` joined on `volantini_flyers.publication_id`).

Expected:
- every page with at least one spesa product (food, cleaning, hygiene, pets) has `context !== 'other'`;
- at least one page has only cleaning or hygiene products, and it comes out `groceries`.

List the pages that have only non-spesa products in the report.

- [ ] **Step 8: Gate 3, catalogs recognized**

Read the first 4 pages of Superstore "Catalogo Giocattolo" (`it_it_991541`) and Ipercoop "Catalogo Addobbo Natale" (`it_it_967857`), in order.

Expected: applying the rule (2 `other` in a row, `none` ignored), each catalog is skipped by page 4.

- [ ] **Step 9: Write the gate results into the spec**

Add a short "Controllo della qualità: esito (data)" paragraph under the gate section in the spec, with the three numbers and the final prompt wording.

- [ ] **Step 10: Commit**

```bash
git add packages/reader/src/lines.ts packages/reader/src/lines.test.ts packages/reader/src/ollama.ts docs/superpowers/specs/2026-12-19-volantini-solo-spesa-design.md
git commit -m "feat(reader): parola sul contesto in testa alla risposta (SPESA/ALTRO/NESSUNO), passata al controllo di qualità"
```

---

### Task 2: `readPage` reads Ollama's stream and stops on ALTRO

**Files:**
- Modify: `packages/reader/src/ollama.ts` (`readPage`)
- Test: `packages/reader/src/ollama.test.ts`

**Interfaces:**
- Consumes: `parseContext`, `parseReply`, `PageReading` (Task 1).
- Produces: `readPage(jpeg: Uint8Array, opts: { url: string; signal?: AbortSignal | undefined; fetch?: typeof fetch; stopOnOther?: boolean }): Promise<PageReading>`.
  - With `stopOnOther: true`, once the first complete line parses as `'other'`, the request is aborted and the result is `{ context: 'other', products: [] }`.
  - Otherwise it reads to `done: true` and returns `parseReply(all content)`.

- [ ] **Step 1: Write the failing tests**

All tests use a fake `fetch` that returns `new Response(ReadableStream)` with NDJSON lines (`{"message":{"content":"…"},"done":false}` … `{"done":true,"total_duration":1}`), split into chunks at arbitrary byte offsets, including in the middle of a JSON line and in the middle of the context word.

- `'legge la risposta a pezzi: contesto e prodotti'`: content `"SP"`, `"ESA\nAIA Polpettine 320 g | 3"`, `",99\n"`. Expect `{ context: 'groceries', products: [{ name: 'AIA Polpettine 320 g', price: 3.99 }] }`, and a request body with `stream: true`.
- `'ALTRO con stopOnOther: interrompe la richiesta senza leggere i prodotti'`: content `"ALTRO\n"`, then a chunk that never arrives (a stream left open). Expect the result `{ context: 'other', products: [] }`, and that the `signal` passed to the fake fetch is aborted.
- `'ALTRO senza stopOnOther: legge fino in fondo'`: expect `context: 'other'` with the products.
- `'NESSUNO senza a capo e poi done: contesto nessuno'`: expect `{ context: 'none', products: [] }`.
- `'flusso finito senza done → OllamaUnavailable "Ollama si è fermato (memoria?)"'`.
- `'una riga {"error": …} nel flusso → OllamaUnavailable col messaggio'`.
- Keep the existing tests for: connection refused → "Ollama non è avviato", 404 model not found, aborted by the caller's signal → rethrows `signal.reason`. Adapt them to the streaming response.

- [ ] **Step 2: Run them to see them fail**

Run: `cd packages/reader && bunx vitest run src/ollama.test.ts`
Expected: FAIL (the body is `stream: false`; the result is an array).

- [ ] **Step 3: Implement streaming in `readPage`**

- Add an internal `AbortController`, aborted when `opts.signal` aborts, and pass its signal to fetch. Keep `dispatcher: noTimeouts()` for the real fetch.
- Decode the body with `TextDecoderStream`, split it on `\n`, and `JSON.parse` each complete line.
- Decide the context once the content contains a `\n`, or at `done`.
- After the internal abort for ALTRO, swallow the resulting `AbortError`. The caller's own abort still rethrows `opts.signal.reason`.

- [ ] **Step 4: Run the tests**

Run: `cd packages/reader && bunx vitest run && bun run typecheck`
Expected: PASS.
Typecheck: `services/api` fails until Task 4, because `deps.read` now returns `PageReading`. That is expected here, and Task 4 fixes it in the same branch.

- [ ] **Step 5: Commit**

```bash
git add packages/reader/src/ollama.ts packages/reader/src/ollama.test.ts
git commit -m "feat(reader): risposta di Ollama letta in flusso; con ALTRO la richiesta si interrompe"
```

---

### Task 3: Columns, migration and store methods

**Files:**
- Modify: `packages/db/src/schema.ts:160-180` (`volantiniFlyers`), `:213-216` (`volantiniDownloadSettings`)
- Create: the migration via `cd packages/db && bun --env-file=../../.env run db:generate`. Expected file: `packages/db/src/migrations/0006_*.sql` (the last one is `0005_volantini_qwen.sql`).
- Modify: `services/api/src/modules/volantini/download-store.ts`
- Create: `services/api/src/modules/volantini/download-store.test.ts`

**Interfaces:**
- Produces (schema):
  - `volantiniFlyers.skippedFromPage: integer('skipped_from_page')` (nullable);
  - `volantiniFlyers.readAll: boolean('read_all').notNull().default(false)`;
  - `volantiniDownloadSettings.onlyGroceries: boolean('only_groceries').notNull().default(true)`.
- Produces (`DownloadStore`, new or changed):
  - `QueuedFlyer` gains `readAll: boolean` (returned by `next()`).
  - `skip(id: string, fromPage: number): Promise<void>`: downloading → downloaded, `downloaded_at = now`, `skipped_from_page = fromPage`, `read_all = false`. Does nothing if the flyer is no longer downloading.
  - `readAll(id: string): Promise<void>`: only if the flyer is downloaded, `skipped_from_page IS NOT NULL` and not expired (same expiry condition as `enqueue`). Sets queued, `queued_at = now`, `read_all = true`, `pages_read = 0`, `error = null`.
  - `finish(id)`: also sets `skipped_from_page = null` and `read_all = false`.
  - `cancel(id)`: queued/downloading with `read_all = true` → `downloaded`, `read_all = false` (`skipped_from_page` untouched). Otherwise → `idle` as today.
  - `requeueInterrupted()`: unchanged; it must keep `read_all`.
  - `onlyGroceries(): Promise<boolean>`: no row means `true`.
  - `setOnlyGroceries(value: boolean): Promise<void>`: upsert on id 1 that does not touch `level`. `setLevel` must not touch `only_groceries` either.

- [ ] **Step 1: Write the failing tests in `download-store.test.ts`**

Use `describeWithTestDb('volantini: archivio della coda', …)`, a `createDownloadStore(testDb(), () => now)` and rows inserted into `volantini_flyers`.

- `'skip: da downloading a downloaded con la pagina del salto; niente se non è più downloading'`
- `'readAll: un saltato non scaduto torna in coda dalla pagina 1 con read_all'`: check status, `pages_read = 0` and `read_all = true`. Products are kept.
- `'readAll: niente su un volantino non saltato, scaduto o già in coda'` (Review Focus 4)
- `'cancel durante una rilettura: torna saltato coi prodotti; un Annulla normale va a idle'` (Review Focus 5)
- `'requeueInterrupted tiene read_all'` (Review Focus 5)
- `'finish dopo una rilettura: scaricato normale, skipped_from_page null'`
- `'onlyGroceries: senza riga true; setOnlyGroceries e setLevel non si toccano a vicenda'`

- [ ] **Step 2: Run them to see them fail**

Run: `cd services/api && bunx vitest run src/modules/volantini/download-store.test.ts`
Expected: FAIL. If `TEST_DATABASE_URL` is missing the tests are skipped: run `bun run db:test` first.

- [ ] **Step 3: Add the columns and generate the migration**

Run `db:generate` and check that the SQL only adds the three columns with their defaults.

- [ ] **Step 4: Implement the store methods**

`cancel`: a single `UPDATE … SET status = CASE WHEN read_all THEN 'downloaded' ELSE 'idle' END, read_all = false`, with the same `WHERE` as today.

- [ ] **Step 5: Run the tests, then migrate the dev DB**

Run: `cd services/api && bunx vitest run src/modules/volantini/download-store.test.ts`
Expected: PASS.
Then: `bun run db:backup && cd packages/db && bun --env-file=../../.env run db:migrate`. The dev DB has real data, hence the backup first.

- [ ] **Step 6: Commit**

```bash
git add packages/db/src/schema.ts packages/db/src/migrations services/api/src/modules/volantini/download-store.ts services/api/src/modules/volantini/download-store.test.ts
git commit -m "feat(volantini): volantino saltato, Leggi comunque e spunta solo spesa nel DB"
```

---

### Task 4: Queue: context check, 2-in-a-row skip, "Leggi comunque"

**Files:**
- Modify: `services/api/src/modules/volantini/download-queue.ts` (`ReaderDeps.read`, `readFlyer`, `DownloadQueue`)
- Modify: `services/api/src/modules/volantini/deps.ts` (wire `read` with `stopOnOther`)
- Test: `services/api/src/modules/volantini/download-queue.test.ts` (fake reader: `read` returns a `PageReading`; a per-page context map, defaulting to `'groceries'`)

**Interfaces:**
- Consumes: `PageReading` (Task 1), `readPage(…, { stopOnOther })` (Task 2), the store methods (Task 3).
- Produces:
  - `ReaderDeps.read(jpeg: Uint8Array, signal: AbortSignal, opts: { stopOnOther: boolean }): Promise<PageReading>`
  - `DownloadQueue.readAll(id: string): Promise<void>`: `store.readAll(id)`, lifts a stop, runs the queue (like `enqueue`).
  - `DownloadQueue.onlyGroceries(): Promise<boolean>`
  - `DownloadQueue.setOnlyGroceries(value: boolean): Promise<void>`: applies from the next page.
  - `DownloadQueue.cancel(id)`: unchanged signature; the store decides between idle and downloaded.

Rule in `readFlyer`. Before each page, `check = (await store.onlyGroceries()) && !f.readAll`. Pass `stopOnOther: check`. Then:
- `context === 'other'` and `check`:
  - `savePage(id, page, pagesRead, [])`;
  - `run += 1`; the first page of the run is remembered;
  - when `run === 2`, call `store.skip(id, firstPageOfRun)` and return (no `finish`).
- `'groceries'`, or `check` is false: save the products, `run = 0`.
- `'none'`: save the products (usually none), `run` unchanged.
- `check` turning false resets `run = 0`.

- [ ] **Step 1: Write the failing tests**

- `'spesa, altro, spesa: la pagina altro si salta senza prodotti e si prosegue'`
- `'due pagine altro di fila: volantino saltato dalla prima delle due, niente finish, le pagine di spesa lette restano'`
- `'una pagina nessuno in mezzo non interrompe la serie: altro, nessuno, altro → saltato dalla prima'`
- `'spunta spenta: le pagine altro si leggono tutte, stopOnOther false'`
- `'spunta spenta a metà: dalla pagina dopo si legge tutto e la serie si azzera'` (Review Focus 3)
- `'Leggi comunque: si rilegge dalla pagina 1 senza controllo e finisce scaricato normale'`
- `'Annulla durante Leggi comunque: torna saltato, non da scaricare'` (Review Focus 5, through the queue)
- `'riavvio durante Leggi comunque: riparte senza controllo'` (Review Focus 5)
- `'il fake read riceve stopOnOther true quando la spunta è accesa'`

Existing tests keep passing, because the default context is `'groceries'`.

- [ ] **Step 2: Run them to see them fail**

Run: `cd services/api && bunx vitest run src/modules/volantini/download-queue.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement the rule, `readAll`, `onlyGroceries` / `setOnlyGroceries`, and wire `deps.ts`**

`read: (jpeg, signal, { stopOnOther }) => readPage(jpeg, { url: ollamaUrl(), signal, stopOnOther })`

- [ ] **Step 4: Run the API tests and the typecheck**

Run: `cd services/api && bunx vitest run src/modules/volantini && bun run typecheck`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add services/api/src/modules/volantini/download-queue.ts services/api/src/modules/volantini/download-queue.test.ts services/api/src/modules/volantini/deps.ts
git commit -m "feat(volantini): la coda salta le pagine non spesa e il volantino dopo 2 di fila; Leggi comunque"
```

---

### Task 5: API: `skippedFromPage`, groceries setting and "Leggi comunque" routes

**Files:**
- Modify: `packages/dc/src/model/downloads.ts` (`SavedFlyer`)
- Modify: `services/api/src/modules/volantini/flyer-store.ts` (map `skippedFromPage` in `listForPlace`)
- Modify: `services/api/src/modules/volantini/schemas.ts`, `router.ts`, `test-app.ts` (fake queue methods)
- Test: `services/api/src/modules/volantini/router.flyers.test.ts`, `flyer-store.test.ts`
- Regenerate: `services/api/openapi.json` (`cd services/api && bun run build`), then `cd packages/api-client && bun run generate` (`schema.gen.ts`).

**Interfaces:**
- Produces:
  - `SavedFlyer.skippedFromPage: number | null`. It is also in `VolantiniSavedFlyerSchema` (`z.number().int().nullable()`).
  - `GET /api/volantini/queue/groceries` → `200 { onlyGroceries: boolean }`.
  - `PUT /api/volantini/queue/groceries`, body `{ onlyGroceries: boolean }` → `204`; an invalid body → `400`.
  - `POST /api/volantini/flyers/read-all`, body `{ id: uuid }` → `204`; an invalid body → `400`.

- [ ] **Step 1: Write the failing tests**

In `router.flyers.test.ts`:
- `'GET /queue/groceries risponde con la spunta'`
- `'PUT /queue/groceries salva la spunta → 204; un corpo non valido → 400'`
- `'POST /flyers/read-all → 204 e chiama readAll con quell id'`
- `'PUT /queue/groceries e POST /flyers/read-all cross-site → 403'`
- update the `saved` fixture with `skippedFromPage: null`.

In `flyer-store.test.ts`: `'listForPlace espone skippedFromPage'`.

- [ ] **Step 2: Run them to see them fail**

Run: `cd services/api && bunx vitest run src/modules/volantini/router.flyers.test.ts src/modules/volantini/flyer-store.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement the type, schema, routes and mapping; regenerate `openapi.json` and `schema.gen.ts`**

- [ ] **Step 4: Run the tests and the typecheck**

Run: `cd services/api && bunx vitest run && cd ../.. && bun run typecheck`
Expected: PASS. The web may fail where it builds `SavedFlyer` fixtures (`flyers.test.ts`, e2e mock); add `skippedFromPage: null` there in this task.

- [ ] **Step 5: Commit**

```bash
git add packages/dc/src/model/downloads.ts services/api packages/api-client/src/schema.gen.ts apps/web/src/features/volantini/lib/flyers.test.ts apps/web/e2e/volantini-mock.ts
git commit -m "feat(volantini): API per la spunta solo spesa, Leggi comunque e pagina del salto"
```

---

### Task 6: Panel: "saltato" row and "Leggi comunque" button

**Files:**
- Modify: `apps/web/src/features/volantini/lib/flyers.ts` (`statusText`, `actionFor`)
- Modify: `apps/web/src/features/volantini/lib/useFlyers.ts` (`readAll`)
- Modify: `apps/web/src/features/volantini/components/FlyersPanel.tsx`
- Test: `apps/web/src/features/volantini/lib/flyers.test.ts`, `apps/web/e2e/volantini.spec.ts`, `apps/web/e2e/volantini-mock.ts`

**Interfaces:**
- Consumes: `SavedFlyer.skippedFromPage`, `POST /api/volantini/flyers/read-all` (Task 5).
- Produces:
  - `actionFor(f): 'download' | 'cancel' | 'retry' | 'readAll' | null`;
  - `FlyersState.readAll(id: string): void`.

- [ ] **Step 1: Write the failing tests**

In `flyers.test.ts`:
- `'statusText: saltato → "saltato: non è spesa (da pag. 3)"; scaduto → "saltato, scaduto"'`
- `'actionFor: saltato non scaduto → readAll; scaduto → null'`

In e2e (`volantini.spec.ts`, using the mock):
- `'un volantino saltato mostra la pagina del salto e Leggi comunque lo rimette in coda'`;
- the mock serves a flyer with `status: 'downloaded', skippedFromPage: 3`;
- it asserts the text `saltato: non è spesa (da pag. 3)`;
- it clicks the button named `Leggi comunque <retailer> · <title>`;
- it polls `mock.posts` for `/api/volantini/flyers/read-all` with `{ id }`.

- [ ] **Step 2: Run them to see them fail**

Run: `cd apps/web && bunx vitest run src/features/volantini/lib/flyers.test.ts`
Expected: FAIL.

- [ ] **Step 3: Implement**

- The button reuses the `variant="outline" size="sm"` pattern of "Scarica", with `aria-label={\`Leggi comunque ${label}\`}`.
- The "nei risultati" checkbox stays for skipped flyers: they are `downloaded`.

- [ ] **Step 4: Run the unit tests and the volantini e2e**

Run: `cd apps/web && bunx vitest run && bunx playwright test volantini`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/volantini apps/web/e2e/volantini.spec.ts apps/web/e2e/volantini-mock.ts
git commit -m "feat(web): volantino saltato nel pannello, con Leggi comunque"
```

---

### Task 7: `/impostazioni` page and the gear in the header

**Files:**
- Create: `apps/web/src/routes/impostazioni.tsx`
- Modify: `apps/web/src/components/Header.tsx` (gear before `ThemeToggle`)
- Modify: `packages/i18n/src/locales/it/common.json`
- Create: `apps/web/e2e/impostazioni.spec.ts`

**Interfaces:**
- Consumes: `GET` / `PUT /api/volantini/queue/groceries` (Task 5), through `makeApiClient()` from `apps/web/src/lib/api.ts`.
- Produces: the route `/impostazioni`, with `head` title `Impostazioni · Risparmio Casa`. The theme is `site` by default (`themeForPath`).
- i18n keys (exact copy):
  - `nav.settings`: "Impostazioni"
  - `settings.title`: "Impostazioni"
  - `settings.volantini.title`: "Volantini"
  - `settings.volantini.onlyGroceries`: "Leggi solo i volantini della spesa"
  - `settings.volantini.onlyGroceriesHint`: "Cibo, bevande, casa e igiene, animali. Le altre pagine si saltano, e dopo 2 di fila si salta il resto del volantino."
  - `settings.unreachable`: "Non riesco a leggere le impostazioni dal server: è acceso?"

- [ ] **Step 1: Write the failing e2e in `impostazioni.spec.ts`**

`page.route('**/api/volantini/queue/groceries')` serves `{ onlyGroceries: true }` on GET and records PUT bodies.

- `'la spunta si legge dal server e si salva'`:
  - click the header link named "Impostazioni" and expect `/impostazioni`;
  - the checkbox named "Leggi solo i volantini della spesa" is checked;
  - click it and poll for the PUT body `{ onlyGroceries: false }`;
  - the checkbox is unchecked.
- `'server spento: messaggio e spunta disabilitata'`: GET aborted → the text from `settings.unreachable` is visible.

- [ ] **Step 2: Run it to see it fail**

Run: `cd apps/web && bunx playwright test impostazioni`
Expected: FAIL (no link, no route).

- [ ] **Step 3: Implement the page, the header link and the i18n keys**

- Header: `Button variant="ghost" size="icon" render={<Link to="/impostazioni" />} nativeButton={false} aria-label={t('nav.settings')}` with the lucide `Settings` icon.
- Page: a `Card` with the "Volantini" section, the `Checkbox` from `@rc/ui/components/checkbox` and the hint text.
  - Disabled until the GET answers.
  - On change: an optimistic update, the PUT, and on failure a revert plus the unreachable message.
- Run `bun run build` (or `bun dev`) once so that `routeTree.gen.ts` includes the new route.

- [ ] **Step 4: Run the e2e, the typecheck and lint**

Run: `cd apps/web && bunx playwright test impostazioni && cd ../.. && bun run typecheck && bun run lint`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/routes/impostazioni.tsx apps/web/src/routeTree.gen.ts apps/web/src/components/Header.tsx packages/i18n/src/locales/it/common.json apps/web/e2e/impostazioni.spec.ts
git commit -m "feat(web): pagina Impostazioni con la spunta Leggi solo i volantini della spesa"
```

---

### Task 8: Docs and full check

**Files:**
- Modify: `CLAUDE.md`, section "Sotto-app Volantini": one bullet on the context word, the setting, the 2-in-a-row rule, `skipped_from_page` / `read_all` and "Leggi comunque". In "Site-wide": the `/impostazioni` page.
- Modify: `README.md`, the Volantini paragraph: one sentence on the setting.
- Modify: the spec status line → `Stato: approvato, implementato`.

- [ ] **Step 1: Update the docs**

- [ ] **Step 2: Run the full check**

Run: `bun run check`
Expected: lint, typecheck, test, build and e2e all pass.

- [ ] **Step 3: Try it in the real app**

1. `bun run dev`, then open `http://localhost:4100/impostazioni`: the checkbox is checked.
2. In Volantini, queue an Ipercoop or Spazio Conad catalog (for example "CATALOGO GIOCATTOLO 2026"): it ends as "saltato: non è spesa (da pag. N)" with N ≤ 3 in about 30 s.
3. "Leggi comunque" puts it back in the queue.

- [ ] **Step 4: Commit**

```bash
git add CLAUDE.md README.md docs/superpowers/specs/2026-12-19-volantini-solo-spesa-design.md
git commit -m "docs: Volantini solo spesa, pagina Impostazioni"
```
