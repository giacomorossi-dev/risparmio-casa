# Volantini, parte 3: scansione automatica — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ogni notte (e all'avvio, se la notte il PC era spento) l'API cerca i volantini nuovi delle insegne di tutti i preset e mette in coda quelli da leggere; lo stesso fanno "Cerca volantini nuovi" e l'aggiunta di un'insegna a un preset.

**Architecture:** Un'operazione sola, `scanAndQueue` (cerca su dc come `POST /scan`, salva, mette in coda i volantini `idle` non scaduti e non annullati a mano più quelli in `error`), usata dalla route `/scan` e da `createAutoScan`. `createAutoScan` è inerte finché `startVolantiniJobs` non la avvia (solo da `dev.ts`): allora controlla all'avvio e ogni 5 minuti se è passata la mezzanotte di Roma dall'ultima esecuzione. Lo stato dell'ultima esecuzione sta in una tabella singola; "annullato a mano" è una colonna di `volantini_flyers`.

**Tech Stack:** Hono + zod-openapi, drizzle/Postgres (migrazione drizzle-kit), Vitest con `describeWithTestDb`, React (TanStack Start), Playwright con l'API finta.

**Spec:** `docs/superpowers/specs/2026-12-20-volantini-flusso-design.md` (sezioni "Parte 3 — Scansione automatica", "Dati", "Decisioni", "Vincoli").

## Global Constraints

- "ogni giorno a mezzanotte (Roma), finché l'API è accesa; all'avvio dell'API, se l'ultima riuscita è di prima dell'ultima mezzanotte".
- "Come gli altri lavori in background: solo da `services/api/src/dev.ts`, spenti da `VOLANTINI_JOBS=off`; senza località o senza preset non fa niente; tutte le richieste a dc passano dalla coda unica."
- In coda: gli `idle` non scaduti tranne gli annullati a mano; quelli in `error`; alla prima esecuzione anche l'arretrato (= gli `idle` già trovati: stessa regola). "Leggi" a mano toglie il segno di annullato.
- Insegne tolte da tutti i preset: escono dalla coda solo i volantini non iniziati (`queued`), quello in lettura finisce, i letti restano.
- Rispetta "Leggi solo i volantini della spesa" e il livello di risorse (li applica già la coda).
- Solo sintassi TypeScript cancellabile in `services/api` e in `@rc/dc/model`. Nessun test tocca dc, Photon o Ollama; i test col DB usano `risparmiocasa_test`.
- Il DB di sviluppo ha dati veri: `bun run db:backup` prima di `db:migrate`.

## Review Focus

1. PC spento o sospeso a mezzanotte: all'avvio (o al primo controllo dopo il risveglio) la ricerca parte una volta sola, non a ogni controllo (Task 2 `dueToRun`).
2. dc che non risponde: l'esecuzione registra l'errore e non si ripete ogni 5 minuti; il riavvio successivo riprova perché l'ultima *riuscita* è vecchia (Task 2 test `un errore si registra e non si ripete fino alla notte dopo`).
3. Un volantino annullato a mano non torna in coda la notte dopo; "Leggi" a mano lo rimette e toglie il segno (Task 1 test di `download-store`, Task 2 test di `scanAndQueue`).
4. Un'insegna tolta da un preset ma ancora in un altro: i suoi volantini restano in coda (Task 3 test `savePresets`).
5. Cambio dell'ora (29 marzo, 25 ottobre): la mezzanotte di Roma resta giusta (Task 2 test di `lastRomeMidnight`).

---

### Task 1: Dati: annullato a mano, stato della ricerca automatica, candidati alla coda

**Files:**
- Modify: `packages/db/src/schema.ts`; `services/api/src/modules/volantini/{download-store,download-queue,flyer-store}.ts` (+ test); `services/api/src/modules/volantini/test-app.ts` (fake)
- Create: `packages/db/src/migrations/0008_volantini_scansione.sql` (+ meta, generati), `services/api/src/modules/volantini/auto-scan-store.ts`, `auto-scan-store.test.ts`

**Interfaces:**
- Produces:
  - colonna `volantini_flyers.cancelled_at timestamptz` (null = non annullato a mano)
  - tabella singola `volantini_auto_scan`: `id smallint pk default 1`, `ran_at timestamptz`, `succeeded_at timestamptz`, `queued integer not null default 0`, `errors jsonb string[] not null default '[]'`
  - `DownloadStore.cancel(id)` mette anche `cancelled_at = now`; `DownloadStore.enqueue(ids)` lo rimette a null; nuovo `DownloadStore.dequeueRetailers(slugs: string[]): Promise<void>` (solo `queued` di quelle insegne → `idle`, o `downloaded` se `read_all`; `read_all` false; `cancelled_at` invariato)
  - `DownloadQueue.dequeueRetailers(slugs: string[]): Promise<void>` (delega allo store)
  - `FlyerStore.toQueue(placeKey: string, retailers: Flyer[]): Promise<string[]>` (volantini della località e delle insegne: `idle` con `cancelled_at` null, oppure `error`; non scaduti; nell'ordine di `listForPlace`)
  - `interface AutoScanStatus { ranAt: string | null; succeededAt: string | null; queued: number; errors: string[] }`; `createAutoScanStore(db)` → `{ get(): Promise<AutoScanStatus>; record(s: { ranAt: Date; succeeded: boolean; queued: number; errors: string[] }): Promise<void> }` (`record` con `succeeded` false lascia `succeeded_at` com'era)

- [ ] **Step 1: Write the failing tests.** `download-store.test.ts`: `annullare segna il volantino come annullato a mano`; `leggerlo a mano toglie il segno`; `dequeueRetailers toglie dalla coda solo i volantini non iniziati di quelle insegne` (uno `queued` di Conad → `idle`, uno `downloading` di Conad resta, uno `queued` di Lidl resta, uno `queued` con `read_all` di Conad → `downloaded`). `flyer-store.test.ts`: `toQueue: i nuovi e quelli in errore, non gli annullati a mano, gli scaduti, i letti, quelli in coda né quelli di altre insegne`. `auto-scan-store.test.ts`: `senza esecuzioni: tutto null e niente errori`; `un'esecuzione non riuscita tiene l'ultima riuscita`.
- [ ] **Step 2: Run** `cd services/api && bunx vitest run src/modules/volantini/download-store.test.ts src/modules/volantini/flyer-store.test.ts src/modules/volantini/auto-scan-store.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.** Schema, then `cd packages/db && set -a; . ../../.env; set +a; bun run db:generate --name volantini_scansione` (only ADD COLUMN + CREATE TABLE) and `bun run db:test`. Stores as above; `fakeDeps` gains the new methods as `unused`.
- [ ] **Step 4: Run** Step 2 and `cd services/api && bunx vitest run src/modules/volantini && bunx tsc --noEmit` — Expected: PASS, no errors. Then `bun run db:backup` and `cd packages/db && bun run db:migrate` on the dev DB — Expected: only `0008` applied.
- [ ] **Step 5: Commit** `feat(volantini): annullati a mano e stato della ricerca automatica`.

### Task 2: La ricerca automatica

**Files:**
- Create: `services/api/src/modules/volantini/rome-time.ts` (+ test), `auto-scan.ts` (+ `auto-scan.test.ts`)
- Modify: `deps.ts` (`autoScan`), `jobs.ts` (+ test), `test-app.ts`, `src/dev.ts`

**Interfaces:**
- Consumes: Task 1 (`toQueue`, `AutoScanStore`, `enqueue`), `loadState` di `user-data.ts`, `findFlyers` di `@rc/dc/server`, `placeKey`, `CatalogStore.getCatalog`.
- Produces:
  - `lastRomeMidnight(now: Date): Date` (l'ultima mezzanotte di Roma ≤ `now`)
  - `dueToRun(status: AutoScanStatus, kind: 'startup' | 'tick', now: Date): boolean` — `startup`: `succeededAt` null o prima di `lastRomeMidnight(now)`; `tick`: `ranAt` null o prima di `lastRomeMidnight(now)`
  - `scanAndQueue(deps: { flyers: Pick<FlyerStore, 'saveScan' | 'toQueue'>; queue: Pick<DownloadQueue, 'enqueue'>; nearbyFlyers: NearbyFlyers }, place: Place, retailers: Flyer[]): Promise<{ scannedAt: string; queued: string[]; errors: string[] }>`
  - `AUTO_SCAN_CHECK = 5 * 60 * 1000`
  - `interface AutoScan { start(): () => void; retailersAdded(slugs: string[]): void; status(): Promise<AutoScanStatus & { enabled: boolean }> }`; `createAutoScan(deps: { db: Database; userId: () => Promise<string>; catalog: Pick<CatalogStore, 'getCatalog'>; flyers; queue; nearbyFlyers; store: AutoScanStore; now: () => Date })`
  - `VolantiniDeps.autoScan: AutoScan`; `startVolantiniJobs` riceve anche `autoScan: Pick<AutoScan, 'start'>` e la avvia (e la ferma nello stop)

Comportamento di `createAutoScan`: l'esecuzione completa legge località e preset dell'utente; senza località salvata, senza insegne o senza insegne note al catalogo non fa niente e non registra; altrimenti `scanAndQueue` con le insegne di tutti i preset (convertite come `toSelection` del web) e `record({ ranAt: now, succeeded: errors.length === 0, queued: n, errors })`; un'eccezione si registra come errore (`succeeded: false`) e si scrive in console. `retailersAdded(slugs)` fa la stessa cosa con le sole insegne date e non registra; prima di `start()` non fa niente. Le esecuzioni non si sovrappongono (una catena di promesse). `start()` controlla subito con `startup` e poi ogni `AUTO_SCAN_CHECK` con `tick` (timer `unref`).

- [ ] **Step 1: Write the failing tests.** `rome-time.test.ts`: `lastRomeMidnight` di `2026-12-20T15:00:00Z` → `2026-12-19T23:00:00Z`; di `2026-07-01T10:00:00Z` → `2026-06-30T22:00:00Z`; di `2026-12-20T23:00:00Z` → sé stesso; di `2026-03-29T12:00:00Z` (dopo il cambio dell'ora) → `2026-03-28T23:00:00Z`; di `2026-10-25T12:00:00Z` → `2026-10-24T22:00:00Z`. `auto-scan.test.ts` (pure): `dueToRun` — startup con riuscita di ieri sera prima di mezzanotte → true; startup con riuscita dopo l'ultima mezzanotte → false; tick con `ranAt` dopo mezzanotte anche se non riuscita → false; tutto null → true. DB (`describeWithTestDb`, `nearbyFlyers` finto, coda finta che raccoglie gli id): `senza località non fa niente e non registra`; `mette in coda i nuovi e quelli in errore, non gli annullati a mano` (`queued` = 2 nello stato); `un errore si registra e non si ripete fino alla notte dopo` (`nearbyFlyers` che lancia → `errors` non vuoto, `succeededAt` null; un secondo controllo `tick` nella stessa notte non chiama `nearbyFlyers`); `retailersAdded cerca solo le insegne nuove e non registra`; `prima di start retailersAdded non fa niente`. `jobs.test.ts`: `avvia la ricerca automatica e la ferma con stop`; con `VOLANTINI_JOBS=off` non la avvia.
- [ ] **Step 2: Run** `cd services/api && bunx vitest run src/modules/volantini/rome-time.test.ts src/modules/volantini/auto-scan.test.ts src/modules/volantini/jobs.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** as above. `lastRomeMidnight` reads Rome's wall clock with `Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', ... })` and corrects for the offset at the result (the change of time happens at 02:00/03:00, never at midnight). `defaultVolantiniDeps` builds `autoScan` with `getOrCreateLocalUser` for `userId`.
- [ ] **Step 4: Run** Step 2 and `cd services/api && bunx vitest run src/modules/volantini && bunx tsc --noEmit` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(volantini): ricerca automatica dei volantini ogni notte`.

### Task 3: Route: "Cerca volantini nuovi" mette in coda, preset che cambiano insegne, stato

**Files:**
- Modify: `services/api/src/modules/volantini/{router,schemas,user-data}.ts`, `router.flyers.test.ts`, `user-data.test.ts`, `services/api/openapi.json`, `packages/api-client/src/schema.gen.ts`
- Create: `services/api/src/modules/volantini/router.presets.test.ts` (se i test del preset non stanno già altrove)

**Interfaces:**
- Consumes: `scanAndQueue`, `AutoScan` (Task 2); `dequeueRetailers` (Task 1).
- Produces:
  - `savePresets(db, userId, presets): Promise<{ added: string[]; removed: string[] }>` — insegne nell'unione di tutti i preset prima e dopo, lette e scritte nella stessa transazione
  - `POST /scan` usa `scanAndQueue` (la risposta resta `VolantiniScanResult`, con i volantini già `queued`)
  - `PUT /presets`: con `removed` → `queue.dequeueRetailers(removed)`; con `added` → `autoScan.retailersAdded(added)` (senza aspettarla)
  - `GET /api/volantini/auto-scan` → `VolantiniAutoScanSchema` `{ enabled: boolean; ranAt: string | null; queued: number; errors: string[] }`

- [ ] **Step 1: Write the failing tests.** `user-data.test.ts`: `savePresets dice quali insegne entrano ed escono dall'unione dei preset` (Conad tolta da un preset ma ancora in un altro → né `added` né `removed`). Router: `POST /scan mette in coda i volantini nuovi`; `PUT /presets che toglie un'insegna la toglie dalla coda`; `PUT /presets che aggiunge un'insegna avvisa la ricerca automatica con le sole nuove`; `GET /auto-scan risponde con lo stato`.
- [ ] **Step 2: Run** `cd services/api && bunx vitest run src/modules/volantini` — Expected: the new tests FAIL.
- [ ] **Step 3: Implement**; regenerate the client: `cd services/api && bun run scripts/emit-openapi.ts && cd ../../packages/api-client && bun run generate`.
- [ ] **Step 4: Run** Step 2 and `bunx tsc --noEmit` in `services/api` and `apps/web` — Expected: PASS.
- [ ] **Step 5: Commit** `feat(volantini): cerca volantini nuovi mette in coda; insegne aggiunte e tolte dai preset`.

### Task 4: Volantini dice quando ha cercato da solo; documenti; controllo

**Files:**
- Create: `apps/web/src/features/volantini/lib/autoScan.ts` (+ test)
- Modify: `apps/web/src/features/volantini/volantini/FlyersTab.tsx`, `e2e/volantini-mock.ts`, `e2e/volantini.spec.ts`, `CLAUDE.md`

**Interfaces:**
- Consumes: `GET /api/volantini/auto-scan` (Task 3).
- Produces: `autoScanText(s: { enabled: boolean; ranAt: string | null; queued: number }, now: Date): string`; mock option `autoScan?: { enabled?: boolean; ranAt?: string | null; queued?: number; errors?: string[] }`.

- [ ] **Step 1: Write the failing tests.** `autoScan.test.ts` (giorni e ore di Roma; `now` = `2026-12-20T10:00:00Z`): `enabled` false → `'Ricerca automatica spenta (VOLANTINI_JOBS=off).'`; `ranAt` null → `'Ogni notte a mezzanotte cerco da solo i volantini nuovi.'`; `ranAt` `2026-12-19T23:03:00Z`, 2 → `'Ultima ricerca automatica: oggi alle 00:03, 2 volantini nuovi.'`; `2026-12-18T23:03:00Z`, 1 → `'… ieri alle 00:03, 1 volantino nuovo.'`; `2026-12-10T23:03:00Z`, 0 → `'… il 11/12 alle 00:03, nessun volantino nuovo.'`. e2e: `la scheda Volantini dice quando ha cercato da solo` (il testo, e con `errors` l'errore in rosso).
- [ ] **Step 2: Run** `cd apps/web && bunx vitest run src/features/volantini/lib/autoScan.test.ts && bun run build && bunx playwright test e2e/volantini.spec.ts -g "da solo"` — Expected: FAIL.
- [ ] **Step 3: Implement.** In FlyersTab, under "Cerca volantini nuovi", a muted line with `autoScanText` (read once when the tab opens) and the errors, if any, in `text-destructive`. `CLAUDE.md`, Volantini: the automatic scan (when it runs, what it queues, `cancelled_at`, `volantini_auto_scan`, `/scan` that queues, insegne aggiunte/tolte, `VOLANTINI_JOBS=off`).
- [ ] **Step 4: Run** `bun run check` at the root — Expected: all green.
- [ ] **Step 5: Commit** `feat(volantini): la scheda Volantini dice quando ha cercato da solo`.
