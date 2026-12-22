# Offerte a due riquadri, quantità nella lista — piano

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Offerte con l'elenco dei gruppi (e i conteggi) a sinistra e le offerte del gruppo scelto a destra, Aggiungi con la quantità, e la quantità salvata nella lista della spesa.

**Architecture:** La quantità entra in `ShoppingItem` (`@rc/dc/model`), nella tabella `volantini_shopping_items` (migrazione 0011, 1 di partenza) e nello schema dell'API. Nel web, `useVolantini().shopping` la legge e la cambia; lo scontrino e "Ho fatto la spesa" la usano. Le Offerte diventano elenco + dettaglio: il gruppo scelto sta nell'indirizzo (`?gruppo=`), due riquadri da `lg`, sotto uno alla volta.

**Tech Stack:** React 19, TanStack Router/Start, shadcn Base UI (`Select`, `Input`, `Button`), Drizzle + Postgres, Hono + zod-openapi, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-22-volantini-offerte-sidebar-design.md`

## Global Constraints

- Quantità: più di zero, al più `MAX_QUANTITY` (10.000), letta con `parseQuantity` di `@rc/dc/model` (accetta la virgola). Un valore non valido non si salva.
- Colonna `quantity double precision NOT NULL DEFAULT 1`; nell'API la quantità si può omettere (vale 1) e torna sempre.
- Totale dello scontrino con `lineCents(quantity, price)`.
- Il DB di sviluppo ha dati veri: `bun run db:backup` prima di migrarlo; nessun test lo tocca.
- Testi in italiano; le app importano solo dai wrapper `@rc/ui/components/<x>`.
- Solo sintassi TS cancellabile in `services/api` e nei pacchetti che importa.

## Review Focus

1. Un gruppo scelto che sparisce (filtro per nome, negozi nascosti, cambio di raggruppamento): sul computer si vede il primo, sul telefono l'elenco. Test in Task 3.
2. Telefono, pagina aperta direttamente su `?gruppo=…` (link o ricarica): "← Prodotti" resta nella pagina e mostra l'elenco, non esce dal sito. Test in Task 3.
3. "Altro…" con 0, lettere o 10.001: non si salva, il campo è segnato non valido; Esc rimette la quantità di prima. Test in Task 2.
4. Voci senza quantità (righe vecchie, un'altra scheda con la versione vecchia, dati importati): valgono 1 nello scontrino e nella chiusura. Test in Task 1 (modello e API).
5. Telefono 360 px: il dettaglio con il menu della quantità e la ✕ non fa scorrere la pagina di lato. Test in Task 3.

---

### Task 1: La quantità si salva con la voce della lista

**Files:**
- Modify: `packages/dc/src/model/shopping.ts` (`ShoppingItem`, `toItem`, `toggleItem`, nuovo `withQuantity`), test `packages/dc/src/model/shopping.test.ts`
- Modify: `packages/db/src/schema.ts` (`volantiniShoppingItems.quantity`); Create: `packages/db/src/migrations/0011_*.sql` con `bun run db:generate` (da `packages/db`)
- Modify: `services/api/src/modules/volantini/schemas.ts` (`VolantiniShoppingItemSchema`), `user-data.ts` (lettura e `replaceShoppingList`), test `user-data.test.ts`; ogni altro punto che costruisce un `ShoppingItem` (il compilatore li indica)
- Regenerate: `services/api/openapi.json` (`cd services/api && bun run build`), `packages/api-client/src/schema.gen.ts` (`cd packages/api-client && bun run generate`)
- Modify: `apps/web/e2e/volantini-mock.ts` (voci della lista con `quantity`)

**Interfaces:**
- Produces: `ShoppingItem.quantity: number`; `withQuantity(items: readonly ShoppingItem[], key: string, quantity: number): ShoppingItem[]`; `toggleItem` aggiunge con `quantity: 1`.

- [ ] **Step 1: Test del modello** in `shopping.test.ts`:
  - `toggleItem aggiunge con quantità 1`: `toggleItem([], row)[0]?.quantity === 1`.
  - `withQuantity cambia solo la voce con quella chiave`: due voci, `withQuantity(items, itemKey(a), 3)` → a 3, b invariata.
  - `una voce salvata senza quantità, o con una non valida, vale 1`: `parseShoppingList(JSON.stringify([{...senza quantity}, {..., quantity: 0}, {..., quantity: 'x'}, {..., quantity: 2.5}]))` → `[1, 1, 1, 2.5]` (voci diverse per nome).
- [ ] **Step 2:** `cd packages/dc && bunx vitest run src/model/shopping.test.ts` → FAIL (quantity undefined / withQuantity non esiste).
- [ ] **Step 3:** Implementare. `toItem`: quantità valida (numero finito > 0 e ≤ `MAX_QUANTITY`) o 1.
- [ ] **Step 4:** Stesso comando → PASS.
- [ ] **Step 5: Test API** in `user-data.test.ts`: `la quantità di una voce si salva e si rilegge; senza, vale 1` — PUT `{ items: [{...item(1,false), quantity: 2.5}, itemSenzaQuantity] }` → 204; `/state` dà `[2.5, 1]`. E `una quantità oltre il massimo non si salva`: quantity 10_001 → 400. Aggiornare il fixture `item()` perché abbia `quantity: 1`.
- [ ] **Step 6:** `cd services/api && bunx vitest run src/modules/volantini/user-data.test.ts` → FAIL.
- [ ] **Step 7:** Schema DB + migrazione (`bun run db:generate`, controllare che lo SQL sia solo l'`ADD COLUMN`), `quantity: quantitySchema.default(1)` (lo stesso `quantitySchema` degli acquisti, spostato sopra se serve), lettura e scrittura in `user-data.ts`. `bun run db:test` per migrare il DB di test.
- [ ] **Step 8:** Stesso comando → PASS; poi `bunx vitest run src/modules/volantini` → tutto verde.
- [ ] **Step 9:** Rigenerare `openapi.json` e `schema.gen.ts`; `bunx tsc --noEmit` in `packages/dc`, `services/api`, `packages/api-client`, `apps/web` puliti (dove il web legge la lista dall'API, `quantity` mancante vale 1).
- [ ] **Step 10:** DB di sviluppo: `bun run db:backup`, poi `cd packages/db && bun run db:migrate`. Controllo in sola lettura: `select count(*), min(quantity) from volantini_shopping_items` → min 1 (o nessuna riga).
- [ ] **Step 11: Commit** `feat(volantini): la quantità si salva con la voce della lista`.

### Task 2: Scontrino e chiusura con la quantità, Aggiungi con la quantità

**Files:**
- Modify: `apps/web/src/features/volantini/lib/useVolantini.tsx` (`shopping.quantity`, `shopping.setQuantity`)
- Modify: `apps/web/src/features/volantini/lista/ShoppingTab.tsx` (`Item`: "2 ×" se diversa da 1; `toSpend` con `lineCents`), `lista/CloseShopDialog.tsx` (`draftOf`: quantità della voce, con la virgola)
- Modify: `apps/web/src/features/volantini/offerte/OfferBits.tsx` (`AddButton` → `AddToList`), `offerte/OffersTable.tsx` (lo usa)
- Test: `apps/web/e2e/volantini.spec.ts`

**Interfaces:**
- Consumes: `ShoppingItem.quantity`, `withQuantity` (Task 1); `parseQuantity`, `lineCents`, `MAX_QUANTITY` di `@rc/dc/model`.
- Produces: `shopping.quantity(r: RowData): number | null` (null = non in lista); `shopping.setQuantity(key: string, q: number): void`; `AddToList({ row, size })` in `OfferBits.tsx`.

`AddToList`: non in lista → pulsante "Aggiungi" (aggiunge 1, come oggi). In lista → `Select` (`aria-label` "Quantità di <prodotto> da <insegna>", voci "1"…"5" e "Altro…") più una ✕ (`aria-label` "Togli <prodotto> da <insegna> dalla lista"). Con quantità fuori da 1–5 interi, o dopo "Altro…", al posto del menu un `Input` stretto (`inputMode="decimal"`, stessa `aria-label`) con la quantità attuale: Invio o uscita salvano se `parseQuantity` la accetta, altrimenti `aria-invalid` e niente salvataggio; Esc rimette quella salvata; una quantità salvata intera da 1 a 5 fa tornare il menu.

- [ ] **Step 1: Test e2e** (prima che il codice esista):
  - Aggiornare `aggiunge un'offerta alla lista della spesa`: dopo "Aggiungi", la riga ha la combobox "Quantità di Latte intero 1 l da Conad" con "1" e il PUT ha `quantity: 1`.
  - `la quantità si sceglie dal menu, con Altro… per di più`: scegliere "3" → ultimo PUT con quantity 3; "Altro…" → campo; scrivere `1,5` + Invio → ultimo PUT 1.5; il campo resta (non intero).
  - `una quantità sbagliata non si salva, Esc la rimette`: dal campo, `0` + Invio → `aria-invalid="true"`, nessun PUT nuovo; `abc` idem; `10001` idem; Esc → il campo torna a mostrare la quantità salvata.
  - `la ✕ toglie dalla lista`: dopo aggiungere, la ✕ → torna "Aggiungi", PUT con lista vuota.
  - `lo scontrino conta la quantità`: lista mock con Latte 1,19 € quantity 2 → la voce mostra "2 ×" e il totale "2,38 €"; una voce con quantity 1 non mostra "1 ×".
  - `Ho fatto la spesa parte con la quantità della lista`: con la stessa lista, nella finestra il campo quantità del latte vale "2".
- [ ] **Step 2:** `cd apps/web && bun run build && bunx playwright test e2e/volantini -g "quantità|aggiunge un'offerta|toglie dalla lista|Ho fatto la spesa parte"` → FAIL.
- [ ] **Step 3:** Implementare (hook, scontrino, chiusura, `AddToList`; aggiornare gli altri test che cercano `^In lista`).
- [ ] **Step 4:** Stesso comando → PASS; poi tutta `bunx playwright test e2e/volantini` → verde.
- [ ] **Step 5: Commit** `feat(volantini): aggiungi con la quantità; scontrino e chiusura la usano`.

### Task 3: Offerte a due riquadri

**Files:**
- Modify: `apps/web/src/features/volantini/lib/offerTable.ts` (+ `offerTable.test.ts`)
- Modify: `apps/web/src/routes/volantini/index.tsx` (`validateSearch` tiene `gruppo?: string`; passa `group`/`onGroup` a `OfferteTab`)
- Modify: `apps/web/src/features/volantini/offerte/OfferteTab.tsx`, `offerte/OffersTable.tsx` (elenco + dettaglio; via `SectionTitle` apri/chiudi), `offerte/OfferFilters.tsx` (il menu "Ordina per" passa in cima al dettaglio, sotto `md`)
- Modify: `CLAUDE.md` (riga delle Offerte)
- Test: `apps/web/e2e/volantini.spec.ts`

**Interfaces:**
- Consumes: `AddToList` (Task 2).
- Produces: `offerCount(section: Section): number` (somma delle righe dei prodotti); `chosenSection(sections: readonly Section[], key: string | undefined): Section | undefined` (quella con la chiave, altrimenti la prima); `OfferteTab` props `group: string | undefined`, `onGroup: (key: string | null, how: 'push' | 'replace') => void`.

Layout: da `lg` griglia `[15rem_minmax(0,1fr)]`: a sinistra `nav` con `aria-label` "Prodotti" / "Negozi" / "Categorie" (secondo il raggruppamento), un pulsante per gruppo (logo o categoria, titolo, `offerCount` a destra, `aria-current="true"` su quello scelto), fermo in alto con scorrimento suo; a destra il dettaglio del gruppo scelto (`chosenSection`): titolo (`h2`, `DISPLAY`) e "N offerte", poi la tabella. Colonne: Prodotto · Negozio (logo + insegna; sotto, `text-xs text-muted-foreground`, titolo del volantino e Apri) · Fino al · Al kg o l · Prezzo · quantità. Raggruppando per negozio la seconda colonna è "Volantino" (titolo e Apri). Oltre 10 prodotti, "Mostra altri". Sotto `lg`: senza gruppo valido nell'indirizzo, l'elenco a tutta larghezza; con un gruppo, il dettaglio con in cima "← Prodotti" (o Negozi, Categorie) e, sotto `md`, il menu "Ordina per"; il dettaglio è la tabella da `md`, le righe compatte sotto. Scegliere: `onGroup(key, wide ? 'replace' : 'push')`. Indietro: se l'ha aperto questa pagina `router.history.back()`, altrimenti `onGroup(null, 'replace')`. Aprendo il dettaglio sotto `lg`, il fuoco va sul suo titolo.

- [ ] **Step 1: Test unitari** in `offerTable.test.ts`: `offerCount conta le righe di tutti i prodotti` (2 prodotti con 2 e 1 righe → 3; sezione vuota → 0); `chosenSection: quella con la chiave, altrimenti la prima, nessuna se non ce ne sono`.
- [ ] **Step 2:** `cd apps/web && bunx vitest run src/features/volantini/lib/offerTable.test.ts` → FAIL; implementare; → PASS.
- [ ] **Step 3: Test e2e** (helper `groupButton(page, name)` = pulsante nella `navigation` del gruppo):
  - Aggiornare `cerca da solo e mostra una sezione per regola` → `a sinistra un gruppo per regola col numero di offerte`: "latte" e "pasta" con i loro numeri; latte scelto (`aria-current`), le sue offerte a destra, quelle di pasta no; clic su pasta → le offerte di pasta, e l'indirizzo ha `gruppo=`; ricaricando resta pasta.
  - Sostituire `una sezione si chiude e si riapre dal suo titolo` con questo.
  - `il nome del volantino sta sotto l'insegna, più piccolo`: nella riga del latte, la cella del negozio ha "Conad" e il titolo del volantino; niente colonna "Volantino".
  - `un gruppo scelto che sparisce col filtro: si vede il primo` (computer, filtro per nome che toglie latte).
  - `sul telefono prima l'elenco, poi le offerte; indietro torna all'elenco` (390 px): elenco visibile, niente offerte; tocco su latte → offerte e "← Prodotti"; `page.goBack()` → elenco, ancora su `/volantini`; di nuovo latte, "← Prodotti" → elenco.
  - `sul telefono, aperto da un link a un gruppo, «← Prodotti» resta nella pagina` (prima pagina aperta: `/volantini?gruppo=ricerca%3Alatte`) → clic → elenco, URL senza `gruppo`, ancora su `/volantini`.
  - `sul telefono un gruppo che non c'è più mostra l'elenco` (`?gruppo=ricerca%3Anulla`).
  - `a 360 px il dettaglio con la quantità non scorre di lato`: aggiungere il latte, `scrollWidth <= clientWidth` del documento.
  - Aggiornare gli altri test che leggono sezioni e titoli (`section`, `heading` nella tabella, raggruppa per negozio/categoria, ordinamenti, telefono) al nuovo layout.
- [ ] **Step 4:** `cd apps/web && bun run build && bunx playwright test e2e/volantini` → i nuovi FAIL.
- [ ] **Step 5:** Implementare il layout; `CLAUDE.md`: le Offerte a due riquadri (`?gruppo=`), quantità in lista.
- [ ] **Step 6:** `bunx playwright test e2e/volantini` → verde; `bunx vitest run src/features/volantini` → verde; `bunx tsc --noEmit` pulito.
- [ ] **Step 7: Commit** `feat(volantini): offerte a due riquadri, elenco dei gruppi e dettaglio`.
