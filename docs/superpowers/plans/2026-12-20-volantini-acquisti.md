# Volantini, parte 2: liste per insegna e acquisti — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Chiudere la lista di un'insegna con "Ho fatto la spesa" (o d'obbligo, per i volantini scaduti) salvando gli acquisti con quantità e prezzo pagato, vederli e correggerli nella scheda Acquisti, e confrontare le offerte con l'ultimo acquisto.

**Architecture:** Logica pura in `@rc/dc/model/purchases.ts` (chiusura di una lista, chiusure d'obbligo, spese per giorno e insegna, differenza di prezzo). Una tabella nuova `volantini_purchases`; la chiusura è una sola richiesta che in una transazione inserisce gli acquisti e riscrive la lista. Nel web: finestra di chiusura, chiusura d'obbligo nel layout di Volantini, scheda Acquisti, riga di confronto nelle Offerte.

**Tech Stack:** come la parte 1 (Hono + zod-openapi, drizzle/Postgres con drizzle-kit, React + TanStack Router, `@rc/ui` su Base UI, Vitest, Playwright con l'API finta).

**Spec:** `docs/superpowers/specs/2026-12-20-volantini-flusso-design.md` (sezione "Parte 2", "Dati", "Vincoli").

## Global Constraints

- Solo sintassi TypeScript cancellabile in `services/api` e nei pacchetti che importa (anche `@rc/dc/model`).
- `exactOptionalPropertyTypes` attivo; le app importano solo i wrapper `@rc/ui/components/<x>`.
- Scritture dalla pagina solo tramite l'API (il controllo `sec-fetch-site` c'è già per tutte le route).
- Aprire Volantini non scrive niente finché lo stato non è caricato; la chiusura d'obbligo scrive solo quando l'utente conferma.
- Nessun test tocca dc, Photon o Ollama; i test col DB usano `describeWithTestDb` su `risparmiocasa_test`; e2e con l'API finta (`e2e/volantini-mock.ts`).
- Testi in italiano, giorni in formato `YYYY-MM-DD` (giorno locale, come `isExpired`), importi con la virgola ("1,19 €" da `euro`).
- Le voci non prese non si salvano mai come acquisti.
- `bun run check` verde alla fine.

## Review Focus

1. Più insegne con volantini scaduti all'apertura: una finestra alla volta, non si chiude senza confermare, e confermando senza aver preso niente le voci scadute spariscono comunque (Task 3 e2e `chiusura d'obbligo, un'insegna alla volta`).
2. Quantità e prezzi scritti a mano: "0,5", "1,5", "1.5" valgono; "", "abc", "0" e negativi bloccano la conferma con il campo segnato (Task 1 `parseAmount`, Task 3 e2e).
3. Rete giù durante la chiusura: la lista resta com'era, la finestra resta aperta con l'errore, e riprovando gli acquisti non si duplicano (id scelti dal browser, `on conflict do nothing`) (Task 2 test `lo stesso acquisto mandato due volte`, Task 3 e2e).
4. Un salvataggio della lista ancora in corso mentre si chiude: la chiusura aspetta che finisca, così le voci comprate non ricompaiono (Task 3 test `idle` del saver).
5. Stesso giorno, due insegne → due spese; stessa insegna, due chiusure nello stesso giorno → una spesa sola con tutte le voci (Task 1 `shoppingTrips`).

---

### Task 1: Logica pura degli acquisti

**Files:**
- Create: `packages/dc/src/model/purchases.ts`, `packages/dc/src/model/purchases.test.ts`
- Modify: `packages/dc/src/model/index.ts` (export)

**Interfaces:**
- Produces:
  - `interface Purchase { id: string; day: string; retailerSlug: string | null; retailerName: string; flyerTitle: string | null; flyerUrl: string; flyerImage: string | null; page: number | null; productName: string; productImage: string | null; query: string | null; flyerPrice: number | null; paidPrice: number; quantity: number; validUntil: string | null; recordedAt: string }` (`retailerName` = `ShoppingItem.flyerName`, `flyerPrice` = `ShoppingItem.price`, `query` = nome della regola)
  - `type NewPurchase = Omit<Purchase, 'recordedAt'>`
  - `type PurchasePatch = { day?: string; paidPrice?: number; quantity?: number }`
  - `interface CloseLine { key: string; taken: boolean; quantity: number; paidPrice: number }` (`key` = `itemKey(item)`)
  - `closeShop(items: readonly ShoppingItem[], shop: string, lines: readonly CloseLine[], opts: { day: string | null; now: Date; newId: () => string }): { purchases: NewPurchase[]; keep: ShoppingItem[] }`
  - `forcedClosures(items: readonly ShoppingItem[], now: Date): { shop: string; items: ShoppingItem[] }[]`
  - `interface Trip { key: string; day: string; retailerName: string; retailerSlug: string | null; purchases: Purchase[]; total: number }`
  - `shoppingTrips(purchases: readonly Purchase[]): Trip[]`
  - `priceChange(offer: number, paid: number): string`
  - `parseAmount(raw: string): number | null`
  - `localDay(now: Date): string` (giorno locale `YYYY-MM-DD`, lo stesso che usa `isExpired`)

- [ ] **Step 1: Write the failing tests** in `purchases.test.ts`, con voci costruite come in `shopping.test.ts`:
  - `closeShop`, chiusura a mano (`day: '2026-12-20'`): la voce presa diventa un acquisto con `day '2026-12-20'`, `quantity` e `paidPrice` della riga, `flyerPrice` = prezzo della voce, `id` da `newId`, ed esce da `keep`; una voce non presa con volantino valido resta in `keep`; una non presa con volantino scaduto non c'è né in `keep` né in `purchases`; le voci di un'altra insegna restano in `keep` nello stesso ordine; una voce senza riga vale non presa.
  - `closeShop`, chiusura d'obbligo (`day: null`): il giorno di ogni acquisto è il `validUntil` della sua voce; senza `validUntil`, `localDay(now)`.
  - `forcedClosures`: solo le voci con `validUntil` passato (voce senza data: mai), una voce per insegna raggruppata sotto `shop` = `flyerName`, insegne in ordine alfabetico italiano; nessuna voce scaduta → `[]`.
  - `shoppingTrips`: stessa insegna e stesso giorno = una spesa con tutte le voci (ordinate per `recordedAt`), insegne diverse lo stesso giorno = due spese; ordine: giorno più recente prima, poi insegna; `total` = Σ `paidPrice × quantity` arrotondato al centesimo (`0.5 × 2,39 + 1 × 1,19` → `2.39`).
  - `priceChange(1.19, 1)` → `'+19%'`; `priceChange(0.9, 1)` → `'−10%'` (segno meno U+2212); `priceChange(1.004, 1)` → `'stesso prezzo'`.
  - `parseAmount`: `'1,5'` → 1.5, `' 1.5 '` → 1.5, `'2'` → 2; `''`, `'abc'`, `'0'`, `'-1'`, `'1,2,3'` → null.
- [ ] **Step 2: Run** `cd packages/dc && bunx vitest run src/model/purchases.test.ts` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement** `purchases.ts` with the signatures above; `closeShop` and `forcedClosures` decide "scaduto" with `isExpired(validUntil, now)` of `shopping.ts`; `localDay` formats the local date as `isExpired` reads it.
- [ ] **Step 4: Run** the same command — Expected: PASS; `cd packages/dc && bunx tsc --noEmit` — Expected: no errors.
- [ ] **Step 5: Commit** `feat(volantini): logica degli acquisti (chiusura, chiusure d'obbligo, spese)`.

### Task 2: Tabella e API degli acquisti

**Files:**
- Modify: `packages/db/src/schema.ts` (tabella `volantini_purchases`), `services/api/src/modules/volantini/{schemas,router,user-data}.ts`, `services/api/openapi.json`, `packages/api-client/src/schema.gen.ts`
- Create: `packages/db/src/migrations/0007_volantini_acquisti.sql` (+ meta, generati), `services/api/src/modules/volantini/purchases-store.ts`, `services/api/src/modules/volantini/purchases-store.test.ts`, `services/api/src/modules/volantini/router.purchases.test.ts`

**Interfaces:**
- Consumes: `Purchase`, `NewPurchase`, `PurchasePatch` (Task 1); `lockUserData`, `replaceShoppingList` di `user-data.ts` (`replaceShoppingList` diventa esportata).
- Produces:
  - tabella `volantini_purchases`: `user_id` (FK users, cascade), `id text`, `day text`, `retailer_slug`, `retailer_name not null`, `flyer_title`, `flyer_url not null`, `flyer_image`, `page integer`, `product_name not null`, `product_image`, `query`, `flyer_price double`, `paid_price double not null`, `quantity double not null`, `valid_until text`, `recorded_at timestamptz not null default now()`; PK `(user_id, id)`; indice `(user_id, day)`. La pulizia dei volantini non la tocca.
  - `listPurchases(db, userId): Promise<Purchase[]>` (giorno più recente prima, poi `recorded_at`)
  - `closeShopping(db, userId, purchases: NewPurchase[], shoppingList: ShoppingItem[]): Promise<void>` (una transazione: `lockUserData`, insert `onConflictDoNothing`, `replaceShoppingList`)
  - `updatePurchase(db, userId, id, patch: PurchasePatch): Promise<Purchase | null>`; `deletePurchase(db, userId, id): Promise<boolean>`
  - route: `GET /api/volantini/purchases` → `{ purchases: Purchase[] }`; `POST /api/volantini/purchases/close` body `{ purchases: NewPurchase[]; shoppingList: ShoppingItem[] }` → 204; `PATCH /api/volantini/purchases/{id}` body `PurchasePatch` (almeno un campo) → 200 `Purchase` | 404; `DELETE /api/volantini/purchases/{id}` → 204 | 404
  - validazione: `id` 1–64 caratteri; `day` `YYYY-MM-DD` di una data vera; `paidPrice` finito, 0–100000; `quantity` finito, > 0 e ≤ 10000; al più 500 acquisti per chiusura
  - `isEmpty` è falso anche con solo acquisti (l'importazione resta solo per un Volantini vuoto)

- [ ] **Step 1: Write the failing tests.** `purchases-store.test.ts` (`describeWithTestDb`): `chiude una spesa: acquisti salvati e lista riscritta insieme`; `lo stesso acquisto mandato due volte resta uno` (stesso `id`); `elenca dal giorno più recente`; `corregge solo i campi dati e restituisce l'acquisto` (patch `{ paidPrice: 0.99 }`: `quantity` e `day` invariati); `correggere o cancellare un acquisto che non c'è` → `null` / `false`; `con un acquisto Volantini non è vuoto` (`isEmpty` false). `router.purchases.test.ts`: `PATCH con quantità 0 → 400`; `DELETE di un id sconosciuto → 404`; `POST /purchases/close da cross-site → 403`; `GET /purchases → { purchases }`.
- [ ] **Step 2: Run** `cd services/api && bunx vitest run src/modules/volantini/purchases-store.test.ts src/modules/volantini/router.purchases.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** table, store, schemas (`.openapi('VolantiniPurchase')`, `'VolantiniNewPurchase'`, `'VolantiniPurchasePatch'`), routes, `isEmpty`. Generate the migration: `cd packages/db && bun run db:generate --name volantini_acquisti`; recreate the test DB with `bun run db:test`. Regenerate the client: `cd services/api && bun run scripts/emit-openapi.ts && cd ../../packages/api-client && bun run generate`.
- [ ] **Step 4: Run** the tests of Step 2 and `cd services/api && bunx vitest run src/modules/volantini` — Expected: PASS; `bunx tsc --noEmit` in `services/api` and `packages/db` — Expected: no errors. Then apply the migration to the development DB, which has real data: `bun run db:backup` first, then `cd packages/db && bun run db:migrate` — Expected: only `0007` applied, no data changed.
- [ ] **Step 5: Commit** `feat(volantini): tabella e API degli acquisti`.

### Task 3: "Ho fatto la spesa" e chiusura d'obbligo

**Files:**
- Create: `apps/web/src/features/volantini/lista/CloseShopDialog.tsx`, `apps/web/src/features/volantini/lista/ForcedClosure.tsx`
- Modify: `apps/web/src/features/volantini/lib/saver.ts` (+ test), `lib/useVolantini.tsx`, `lista/ShoppingTab.tsx`, `routes/volantini/route.tsx`, `e2e/volantini-mock.ts`, `e2e/volantini.spec.ts`

**Interfaces:**
- Consumes: `closeShop`, `forcedClosures`, `parseAmount`, `localDay`, `CloseLine` (Task 1); `POST /purchases/close`, `GET /purchases` (Task 2).
- Produces:
  - `createSaver(...)` returns also `idle(): Promise<void>` (resolves when nothing is saving or waiting)
  - in `Volantini`: `purchases: { list: Purchase[] | null; error: string | null; close(shop: string, lines: CloseLine[], forced: boolean): Promise<boolean>; update(id: string, patch: PurchasePatch): Promise<boolean>; remove(id: string): Promise<boolean> }`; `close` waits `idle()` of the list saver, computes `closeShop` (`day: forced ? null : localDay(now)`, `newId: crypto.randomUUID`), POSTs, and only on success puts `keep` into the list without saving it again and reads `GET /purchases`; on failure nothing changes locally and `error` says why
  - `shopping.removeExpired` and the "Togli gli scaduti" button go away: the forced closure takes their place
  - `CloseShopDialog({ shop, items, forced, onDone, onCancel })`
  - mock: `purchases?: Purchase[]` option; GET/POST/PATCH/DELETE `/api/volantini/purchases*` routes; `Mock` gains `patches` and `deletes`

- [ ] **Step 1: Write the failing tests.** `saver.test.ts`: `idle aspetta che finisca il salvataggio in corso e quello in attesa`. e2e: `ho fatto la spesa: le voci prese diventano acquisti, le altre valide restano` (Conad: Latte preso con quantità "2" e prezzo "1,10", Pane non preso → POST close con 1 acquisto `{ productName: 'Latte intero 1 l', quantity: 2, paidPrice: 1.1, flyerPrice: 1.19, day: <oggi> }` e `shoppingList` con Pane; la ricevuta di Conad mostra solo Pane); `quantità e prezzo sbagliati bloccano la conferma` ("0" e "abc" → campo `aria-invalid`, pulsante disabilitato); `se la chiusura non riesce la lista resta com'era` (POST 500 → messaggio nella finestra, voci ancora in lista); `chiusura d'obbligo, un'insegna alla volta` (voci scadute di Conad e Lidl → finestra "Volantini scaduti: Conad" senza Annulla, Escape non la chiude; conferma senza prese → poi "Volantini scaduti: Lidl"; giorno dell'acquisto = `validUntil`); `aprire Volantini con voci scadute non scrive niente finché non si conferma`. Update the list tests whose fixtures had expired items (they would now open the forced closure); drop `toglie gli scaduti`.
- [ ] **Step 2: Run** `cd apps/web && bunx vitest run src/features/volantini/lib/saver.test.ts && bun run build && bunx playwright test e2e/volantini.spec.ts` — Expected: the new tests FAIL.
- [ ] **Step 3: Implement.** The dialog: one row per voce with Checkbox "Preso: {nome}" (spuntata se `purchased`), Input "Quantità di {nome}" (`inputMode="decimal"`, "1"), Input "Prezzo a pezzo di {nome}" (prezzo del volantino con la virgola), total of the taken lines, buttons "Annulla" (not when forced) and "Registra la spesa". Forced: title "Volantini scaduti: {insegna}", one line explaining that the taken ones are saved with the flyer's end date and the others leave the list; the Base UI dialog must not close on Escape or outside press (check the current `@base-ui/react` Dialog API with Context7). `ForcedClosure` sits in the Volantini layout, shows `forcedClosures(items, new Date())[0]` once the state is ready, and moves to the next insegna after each confirm. Button "Ho fatto la spesa" in every receipt.
- [ ] **Step 4: Run** Step 2 commands — Expected: PASS; lint and `tsc` clean.
- [ ] **Step 5: Commit** `feat(volantini): ho fatto la spesa e chiusura d'obbligo dei volantini scaduti`.

### Task 4: Scheda Acquisti

**Files:**
- Create: `apps/web/src/features/volantini/acquisti/PurchasesTab.tsx`
- Modify: `components/VolantiniTabs.tsx` (scheda "Acquisti", `?scheda=acquisti`), `routes/volantini/index.tsx`, `e2e/volantini.spec.ts`

**Interfaces:**
- Consumes: `shoppingTrips`, `Trip`, `parseAmount` (Task 1); `purchases.update` / `purchases.remove` (Task 3); `euro`, `dayMonth`, `RetailerLogo`.

- [ ] **Step 1: Write the failing e2e tests:** `acquisti: una spesa per giorno e insegna, con il totale` (fixture: two purchases same day Conad, one Lidl another day → two trips, Conad first if more recent, total "3,58 €"); `correggere prezzo, quantità e data di un acquisto` (Modifica → "Prezzo a pezzo" "0,99" → Salva → PATCH `/api/volantini/purchases/<id>` body `{ paidPrice: 0.99 }`, total updated); `cancellare un acquisto chiede conferma` (Cancella → "Sì, cancella" → DELETE path); `senza acquisti spiega da dove arrivano`.
- [ ] **Step 2: Run** `cd apps/web && bun run build && bunx playwright test e2e/volantini.spec.ts -g acquist` — Expected: FAIL.
- [ ] **Step 3: Implement.** Each trip is a section labelled "{giorno} · {insegna}" with logo, total and the purchases (nome, quantità × prezzo pagato, prezzo del volantino se diverso, pag. N); a purchase opens an inline form (Data `type="date"`, Quantità, Prezzo a pezzo; Salva/Annulla; Salva sends only the changed fields); "Cancella" asks "Sì, cancella" on the spot. Empty: "Nessun acquisto ancora. Chiudendo una lista con «Ho fatto la spesa», quello che hai preso finisce qui."
- [ ] **Step 4: Run** the e2e file — Expected: PASS.
- [ ] **Step 5: Commit** `feat(volantini): scheda Acquisti con correzione e cancellazione`.

### Task 5: Confronto con l'ultimo acquisto, documenti, controllo

**Files:**
- Modify: `apps/web/src/features/volantini/lib/sameProduct.ts` (+ test), `offerte/RuleResults.tsx`, `e2e/volantini.spec.ts`, `CLAUDE.md`
- Create: `apps/web/src/features/volantini/lib/lastPurchase.ts` (+ test)

**Interfaces:**
- Consumes: `priceChange` (Task 1); `purchases.list` (Task 3).
- Produces: `isSameProduct(a: string, b: string): boolean` (the rule `sameProducts` already uses: same numbers, Dice ≥ 0,82; `sameProducts` uses it); `lastPurchaseLike(name: string, purchases: readonly Purchase[]): Purchase | null` (most recent by `day`, then `recordedAt`).

- [ ] **Step 1: Write the failing tests:** `isSameProduct` ("DETERSIGIVO Pril 16 capsule" vs "Detersivo Pril 16 capsule" → true; "Italpizza 24x38" vs "Italpizza 26x38" → false); `lastPurchaseLike` (the newest of two matching, null with none); e2e `un'offerta già comprata mostra l'ultimo prezzo pagato e la differenza` (purchase "Latte intero 1 l" paid 1,00 € on day(-3) at Conad → under the product "Pagato 1,00 € il DD/MM da Conad" and on the Conad offer "+19%").
- [ ] **Step 2: Run** `cd apps/web && bunx vitest run src/features/volantini/lib && bun run build && bunx playwright test e2e/volantini.spec.ts -g "già comprata"` — Expected: FAIL.
- [ ] **Step 3: Implement:** in `ProductItem`, the last purchase like the product's name as a muted line "Pagato {euro} il {dd/mm} da {insegna}"; in each `OfferRow` with a price, `priceChange(row.price, purchase.paidPrice)` next to the price. Update `CLAUDE.md` (Volantini: liste per insegna, "Ho fatto la spesa", chiusura d'obbligo, tabella `volantini_purchases`, scheda Acquisti, confronto).
- [ ] **Step 4: Run** `bun run check` at the root — Expected: all green. Look at `/volantini` (Lista, Acquisti, an offer with a past purchase) in the dev server, light and dark and 390 px.
- [ ] **Step 5: Commit** `feat(volantini): confronto delle offerte con l'ultimo acquisto`.
