# Dispensa: un prodotto per riga — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Il prodotto della Dispensa diventa una riga del foglio (nome, marca, confezione, prezzo, negozio, ⭐/💸, extra, sezione, scorta, foto) e la pagina una tabella per sezioni.

**Architecture:** Le opzioni si fondono nel prodotto e i tag diventano sezioni (migrazioni 0016 aggiunge e copia, 0017 toglie). L'API espone i campi nuovi e `/sections`; il web ha una tabella per sezione (da `lg`) o righe compatte, una finestra del prodotto con tutti i campi e la finestra «Sezioni».

**Tech Stack:** drizzle-orm 0.45 + drizzle-kit, Hono + zod-openapi, React 19, shadcn Base UI (`Table`, `DropdownMenu`, `AlertDialog`, `Select`), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-28-dispensa-prodotti-design.md`

## Global Constraints

- Solo sintassi TS cancellabile in `services/api` e `packages/db`.
- Spaziature a multipli di 4 px; pulsanti spenti raggiungibili con `focusableWhenDisabled` + `aria-disabled:opacity-50`; i primitivi si importano dai wrapper `@rc/ui/components/<x>`.
- Testi esatti: «Nuovo prodotto», «Negozi», «Sezioni», «Senza sezione», «Nessun prodotto in questa sezione.», intestazioni «Foto», «Prodotto», «Qualità», «Confezione», «Prezzo», «Negozio», «Scorta»; ⭐ = «Qualità», 💸 = «Risparmio» per i lettori di schermo; «più conveniente»; menu «Azioni per {titolo}» con «Carico…», «Modifica», «Elimina»; conferma «Eliminare «{titolo}»?», «Spariscono anche la scorta e la foto.», «No», «Sì, elimina»; finestra: «Nome», «Marca», «Quantità per confezione», «Unità», «Prezzo (€)», «Negozio», «Qualità o risparmio» con «⭐ Qualità», «💸 Risparmio», «Nessuna», «Sezione», «Come la conti», «Extra».
- Titolo di un prodotto = marca + nome («Svelto Detergente piatti»); etichetta nei menu = titolo · confezione («Svelto Detergente piatti · 3 Litro»).
- Il DB di sviluppo ha dati veri: `bun run db:backup` prima di migrarlo; nessun dato di prova ci resta.

## Review Focus

1. La migrazione sui dati veri: un prodotto con due opzioni diventa due prodotti, la scorta resta al primo, tag → sezione, descrizione → Extra; niente si perde.
2. In modifica `null` svuota un campo, un campo omesso resta com'è; prezzo 0 va bene, quantità 0 no.
3. Nomi, marche ed Extra lunghi non rompono la tabella a `lg` (contenuto largo 976 px).
4. «Metti in dispensa» con più voci dello stesso nome: le etichette si distinguono e la voce di partenza è sempre la stessa.
5. Il livello scelto dal menu della riga si salva una volta e il fuoco resta sul menu.

---

### Task 1: Dati e API

**Files:**
- Modify: `packages/db/src/schema.ts`, `packages/db/src/index.ts`
- Create: `packages/db/src/migrations/0016_dispensa_prodotti.sql`, `0017_dispensa_prodotti_pulizia.sql` (+ meta, generati)
- Modify: `services/api/src/modules/dispensa/{schemas,router,stock-in}.ts`
- Test: `services/api/src/modules/dispensa/router.test.ts` (riscritto per prodotti e sezioni), `router.scorte.test.ts`, `router.stockin.test.ts`, `router.foto.test.ts` (adattati)
- Regenerate: `services/api/openapi.json`, `packages/api-client/src/schema.gen.ts`

**Interfaces — Produces:**
- `dispensaSections` (tabella), `dispensaChoice` (enum `quality|saving`), colonne nuove di `dispensaProducts`.
- Schemi OpenAPI `DispensaSection`, `DispensaSectionInput`, `DispensaProduct` (`id, name, brand, packageQty, unit, packagePrice, unitPrice, storeId, choice, note, sectionId, imageUrl, currentStock, tracking, level, levelCheckedAt, createdAt, updatedAt`), `DispensaProductInput`, `DispensaMovementInput` senza `optionId`.

- [ ] **Step 1: schema, passo A** — aggiungere `dispensaChoice`, `dispensaSections`, le colonne nuove di `dispensaProducts`, `unit` facoltativa, lasciando le tabelle vecchie. `bun --env-file=../../.env run db:generate --name dispensa_prodotti` in `packages/db`. Expected: `0016_dispensa_prodotti.sql` senza domande di drizzle-kit.
- [ ] **Step 2: copia dei dati** in fondo a 0016 (con `--> statement-breakpoint`): sezioni dai tag (stesso id, `label` → `name`), `section_id` = primo tag per nome, `note` = descrizione, l'opzione più vecchia nel prodotto (stelle 3 → `quality`, 1 → `saving`; `note` = coalesce(nota dell'opzione, note)), le altre opzioni → prodotti nuovi (nome, unità, sezione, a pezzi).
- [ ] **Step 3: schema, passo B** — togliere `dispensaTags`, `dispensaProductTags`, `dispensaProductOptions`, `optionId` dei movimenti, `description`; `db:generate --name dispensa_prodotti_pulizia`. Expected: 0017 con soli DROP, senza domande.
- [ ] **Step 4: test che falliscono** in `router.test.ts`:
  - `un prodotto ha marca, confezione, prezzo, negozio, scelta, extra e sezione` — POST con tutti i campi (`packageQty: 3, packagePrice: 2.97`) → 201, campi uguali, `unitPrice` ≈ 0.99.
  - `basta il nome` — POST `{ name: 'Scottex' }` → `brand, unit, packageQty, packagePrice, unitPrice, storeId, choice, note, sectionId` tutti `null`.
  - `in modifica null svuota un campo, omesso lo lascia` — PATCH `{ brand: null, packagePrice: null }` → quei due `null`, `unit` invariata, `unitPrice` null.
  - `prezzo zero va bene, quantità zero no` — POST `packagePrice: 0` → 201; POST `packageQty: 0` → 400.
  - `negozio o sezione di un altro utente: 404`.
  - `sezioni: crea, rinomina, elimina; i prodotti restano senza sezione`.
  - `l'elenco è in ordine di nome, poi marca`.
  - `le opzioni non ci sono più` — POST `/products/{id}/options` → 404.
- [ ] **Step 5: run** `cd services/api && bunx vitest run src/modules/dispensa` — Expected: FAIL (campi e route mancanti).
- [ ] **Step 6: API** — schemi e router come nell'Interfaces; `assertSectionOwned` come `assertStoreOwned`; stock-in crea le voci nuove con `unit: null`; adattare scorte/stockin/foto test ai campi nuovi.
- [ ] **Step 7: run** — Expected: tutti i test Dispensa PASS; `tsc --noEmit` dell'API pulito.
- [ ] **Step 8: migrazione provata su una copia** — ripristinare l'ultimo backup in `risparmiocasa_migtest`, `db:migrate` con `DATABASE_URL` su quella copia; Expected: «Detergente piatti» Svelto (⭐, scorta 5, Risparmio Casa, Extra «Pacco da 3») e Dexal (💸, scorta 0); poi `DROP DATABASE risparmiocasa_migtest`.
- [ ] **Step 9: rigenerare** openapi e client; DB di test (`bun run db:test`) e, dopo `bun run db:backup`, quello di sviluppo migrati.
- [ ] **Step 10: commit** `feat(dispensa): il prodotto ha marca, confezione, prezzo e sezione; via opzioni e tag`.

### Task 2: La pagina a tabella

**Files:**
- Modify: `apps/web/src/features/dispensa/lib/stock.ts` (+ `stock.test.ts`), `lib/useDispensa.tsx`, `components/ToCheck.tsx`, `components/ProductDialog.tsx` (solo per compilare: niente tag e descrizione, unità facoltativa), `routes/dispensa/index.tsx`
- Create: `components/ProductTable.tsx` (gruppi per sezione, tabella e righe compatte), `components/StockCell.tsx` (−1/+1 o menu del livello), `components/RowActions.tsx` (menu ⋯ e conferma)
- Delete: `components/ProductCard.tsx`, `components/OptionDialog.tsx`
- Test: `apps/web/e2e/dispensa-prodotti.spec.ts` (nuovo), `e2e/dispensa-mock.ts`, `e2e/dispensa-scorte.spec.ts`, `e2e/dispensa-foto.spec.ts` (adattati)

**Interfaces — Consumes:** i tipi `DispensaProduct`, `DispensaSection` dal client del Task 1.
**Produces (in `lib/stock.ts`):**
- `unitPrice(p: Pick<DispensaProduct,'packagePrice'|'packageQty'>): number | null`
- `productTitle(p: Pick<DispensaProduct,'brand'|'name'>): string`
- `sizeText(p: Pick<DispensaProduct,'packageQty'|'unit'>): string`
- `productLabel(p): string` = titolo · confezione (senza « · » se la confezione è vuota)
- `euro(n: number): string`; `unitPriceText(p): string | null`
- `cheapestIds(products: readonly DispensaProduct[]): Set<string>`
- `sectionGroups(products, sections): { key: string; title: string; products: DispensaProduct[] }[]`
- in `useDispensa`: `sections`, `createSection`, `updateSection`, `deleteSection` al posto dei tag; niente opzioni.

- [ ] **Step 1: test unitari che falliscono** in `stock.test.ts`: `unitPrice` (2.97/3 ≈ 0.99; null senza prezzo, con quantità null o 0); `productTitle` («Svelto Detergente piatti»; senza marca il nome); `sizeText` (`3 Litro`, `0,94 Litro`, `Litro`, `3`, `''`); `productLabel` («Svelto Detergente piatti · 3 Litro», senza confezione il solo titolo); `euro` (`2,97 €`, `0,041 €`); `unitPriceText` (`0,99 €/Litro`, null senza unità); `cheapestIds` (Svelto 0,99 e Dexal 0,597 €/Litro → solo Dexal; un prodotto solo → vuoto; unità diverse → vuoto; «detergente PIATTI» confrontato con «Detergente piatti»); `sectionGroups` (sezioni in ordine alfabetico, una vuota c'è, «Senza sezione» in fondo e solo se ha prodotti; dentro: nome, poi ⭐ < 💸 < nessuna, poi marca, poi quantità).
- [ ] **Step 2: run** `cd apps/web && bunx vitest run src/features/dispensa` — Expected: FAIL.
- [ ] **Step 3: helper** in `stock.ts`.
- [ ] **Step 4: e2e che falliscono** in `dispensa-prodotti.spec.ts` (mock con sezioni):
  - `la tabella divide i prodotti per sezione, come il foglio` — intestazioni delle schede in ordine, righe nell'ordine di `sectionGroups`, «Nessun prodotto in questa sezione.» per una vuota, «Senza sezione» per ultima.
  - `una riga dice marca, confezione, prezzo, prezzo unitario e negozio` — testi «Svelto Detergente piatti», «3 Litro», «2,97 €», «0,99 €/Litro», «Risparmio Casa»; «più conveniente» solo sulla riga Dexal; ⭐ con nome accessibile «Qualità».
  - `sul telefono le righe compatte` (390 px) — nessuna `table`, la riga dice «3 Litro · Risparmio Casa».
  - `Elimina chiede conferma` — «No» non manda niente e il fuoco torna su «Azioni per …»; «Sì, elimina» manda DELETE e il fuoco va su «Nuovo prodotto».
  - `a occhio: il livello si sceglie dal menu della riga` — scelto «Poco», PATCH `{ level: 1 }` una volta, «ti serve!» compare, fuoco sul menu.
- [ ] **Step 5: run** `cd apps/web && bun run build && bunx playwright test e2e/dispensa-prodotti.spec.ts --reporter=line` — Expected: FAIL.
- [ ] **Step 6: pagina** — `ProductTable`, `StockCell`, `RowActions`, la pagina con «Sezioni» al posto di «Tag» (la finestra arriva nel Task 3: per ora il pulsante apre `TagsDialog` adattato o nulla → Ruling se serve), `useDispensa` coi campi nuovi, `ToCheck` col titolo; riga con `data-testid="product-row"` e `data-product-name` = nome.
- [ ] **Step 7: adattare** mock (`MockProduct` coi campi nuovi, `sections`, route `/sections` e DELETE dei prodotti registrati) e gli e2e di scorte e foto alla riga (le azioni stanno nel menu ⋯).
- [ ] **Step 8: run** unit Dispensa + `bunx playwright test e2e/dispensa-*.spec.ts e2e/volantini*.spec.ts` — Expected: PASS; `tsc --noEmit` del web pulito.
- [ ] **Step 9: commit** `feat(dispensa): la pagina è una tabella per sezioni, come il foglio`.

### Task 3: Le finestre

**Files:**
- Modify: `components/ProductDialog.tsx`, `components/StockMovementDialog.tsx`, `components/StockInDialog.tsx`, `routes/dispensa/index.tsx`, `e2e/dispensa.spec.ts`, `CLAUDE.md`
- Create: `components/SectionsDialog.tsx`; Delete: `components/TagsDialog.tsx`
- Test: `e2e/dispensa-prodotti.spec.ts` (aggiunte), `e2e/volantini.spec.ts` (etichette di «Metti in dispensa»)

**Interfaces — Consumes:** `productTitle`, `productLabel`, `sizeText` (Task 2); `parseNumber` di `apps/web/src/lib/calc`.

- [ ] **Step 1: e2e che falliscono**:
  - `nuovo prodotto con tutti i campi` — compilati Nome, Marca, «0,94», «Litro», «4,07 €», negozio, «⭐ Qualità», sezione, Extra → `created` = `{ name, brand, packageQty: 0.94, unit: 'Litro', packagePrice: 4.07, storeId, choice: 'quality', sectionId, note, tracking: 'pieces' }`.
  - `in modifica svuotare la marca manda null` — PATCH con `brand: null`.
  - `quantità o prezzo sbagliati lo dicono e Salva resta spento` — «abc» → messaggio sotto il campo, Salva `aria-disabled="true"` e raggiungibile.
  - `Sezioni: aggiungi, rinomina, elimina` — il mock riceve POST, PATCH, DELETE di `/sections`.
  - `il carico parte dal negozio del prodotto` — movimento con lo `storeId` del prodotto.
  - in `volantini.spec.ts`: `«Metti in dispensa» chiama le voci con marca e confezione` — l'opzione «Svelto Detergente piatti · 3 Litro» c'è.
- [ ] **Step 2: run** — Expected: FAIL.
- [ ] **Step 3: finestre** — `ProductDialog` coi campi e l'ordine della spec (in modifica manda `null` per i facoltativi vuoti; contenuto che scorre se non ci sta); `SectionsDialog`; `StockMovementDialog` senza opzione, negozio di partenza = quello del prodotto, se no l'ultimo usato; `StockInDialog` con `productLabel`, ordinato per etichetta; `dispensa.spec.ts` (opt-in) aggiornato; `CLAUDE.md` (sezione Dispensa).
- [ ] **Step 4: run** e2e Dispensa + Volantini e unit — Expected: PASS.
- [ ] **Step 5: commit** `feat(dispensa): la finestra del prodotto ha tutti i campi del foglio; sezioni`.

## Dopo il merge: l'import (una tantum, fuori dal repo)

Programma Python nella scratchpad (`python3 -I`, PIL): legge `~/Downloads/Prodotti casa.xlsx`, foglio «Cucina», e carica via API secondo la spec. Prima una prova contro un'API temporanea sul DB di test (porta 4109, `VOLANTINI_JOBS=off`), poi `bun run db:backup`, cancellazione dei prodotti di adesso e import vero sull'API di sviluppo (4101). Controllo: 58 prodotti, 54 foto, 8 sezioni, scorte del foglio.
