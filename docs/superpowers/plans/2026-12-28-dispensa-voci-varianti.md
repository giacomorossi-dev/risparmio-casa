# Dispensa: voci e varianti — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Una voce madre («Detergente piatti») con le sue varianti (i prodotti di oggi), il totale delle varianti e le soglie sulla voce.

**Architecture:** Tabella nuova `dispensa_groups` (nome, sezione, modo, livello, soglie, unità delle soglie); `dispensa_products` perde nome, sezione, modo e livello e prende `group_id`. L'API dà le voci (`/groups`) e i prodotti con `groupId` e, in sola lettura, `name`, `sectionId`, `tracking` della voce. Il web calcola il livello della voce da tutte le varianti (`groupSummary`), la tabella mostra le voci con le varianti sotto, la voce ha la sua pagina.

**Tech Stack:** Drizzle (migrazioni generate + dati a mano), Hono zod-openapi, React 19 + TanStack Router, Vitest, Playwright con l'API finta.

**Spec:** `docs/superpowers/specs/2026-12-28-dispensa-voci-varianti-design.md`

## Global Constraints

- Il DB di sviluppo ha i dati veri: la migrazione si prova prima su una copia, poi `bun run db:backup` e solo allora sul DB vero.
- Migrazioni in due passi come 0016/0017: 0019 aggiunge e sposta i dati, 0020 toglie le colonne (drizzle-kit chiede conferme interattive se si aggiunge e toglie nella stessa tabella insieme).
- Sintassi TS cancellabile in `services/api` (niente enum, namespace, parameter properties).
- Spaziature a multipli di 4 px; pulsanti spenti col fuoco: `focusableWhenDisabled` + `aria-disabled:opacity-50`; le parti dell'interfaccia non spariscono secondo i dati; import dai wrapper `@rc/ui/components/<x>`.
- `routeTree.gen.ts` lo rigenera solo `bun run build` / `bun dev`.

## Review Focus

1. Migrazione sui dati veri: 58 prodotti → 42 voci, movimenti, foto e collegamenti restano sulla stessa variante; nessuna voce senza sezione inventata.
2. Una voce a pezzi senza soglie si comporta come oggi le alternative: «ti serve» con 1 pezzo o meno in tutto.
3. Unità che non si convertono («Pacco da 100», «Unità» con «Conta in» litri): contano nei pezzi, non nella quantità, e non rompono il conto.
4. Cambiare la voce di una variante (PATCH `groupId`) verso una voce di un altro utente: 404.
5. «Metti in dispensa» su una voce a occhio: il livello va a Tanto sulla voce; una «Nuova voce» col nome di una voce senza varianti la riusa e le aggiunge una variante.

---

### Task 1: DB, migrazione e API

**Files:**
- Modify: `packages/db/src/schema.ts`; Create: `packages/db/src/migrations/0019_*.sql` (+ dati a mano), `0020_*.sql`
- Modify: `services/api/src/modules/dispensa/{schemas,router,stock-in}.ts` e i loro test; regenerate `services/api/openapi.json`, `packages/api-client/src/schema.gen.ts`

**Interfaces — Produces:**
- `dispensaGroups` (Drizzle): `id, userId, name, sectionId (set null), tracking (dispensa_tracking, default pieces), level smallint 0–3 (CHECK), levelCheckedAt, lowBelow numeric(12,4), fullFrom numeric(12,4), countUnit text, createdAt, updatedAt`. `dispensaProducts.groupId` uuid not null → groups, cascade.
- API schema `DispensaGroup { id, name, sectionId, tracking, level, levelCheckedAt, lowBelow, fullFrom, countUnit, createdAt, updatedAt }`, `DispensaGroupInput { name, sectionId?, tracking?, level?, lowBelow?, fullFrom?, countUnit? }` (`countUnit` ∈ `'l' | 'kg' | 'lavaggio' | 'capsula' | 'rotolo' | 'strappo'`, null = pezzi; soglie > 0, null le toglie).
- Routes: `GET/POST /groups`, `PATCH/DELETE /groups/{id}` (PATCH con `level` segna `levelCheckedAt`).
- `DispensaProduct` prende `groupId`; tiene `name`, `sectionId`, `tracking` (dalla voce); perde `level`, `levelCheckedAt`. `DispensaProductInput`: `groupId` (obbligatorio creando, PATCH lo cambia), niente `name/sectionId/tracking/level`.
- Stock-in: a occhio il livello va sulla voce; `newName` crea voce + variante, o riusa la voce col nome (la sua prima variante, o una variante nuova).

- [ ] Step 1: test API che falliscono: CRUD delle voci, prodotto con `groupId` (404 con una voce d'altri), prodotto che porta nome/sezione/modo della voce, `PATCH /groups` livello segna la data, eliminare una voce elimina le varianti, stock-in a occhio sulla voce, `newName` che riusa una voce vuota. Adattare i test esistenti (helper `group(name)`).
- [ ] Step 2: eseguirli — FAIL.
- [ ] Step 3: schema + `db:generate` in due passi; 0019 con i dati: una voce per (utente, sezione, `lower(trim(name))`), nome del primo per data, a occhio se uno lo era (livello e controllo più alti dei prodotti a occhio).
- [ ] Step 4: API e stock-in; `bun run --cwd services/api build` per openapi.json, `bun run --cwd packages/api-client generate`.
- [ ] Step 5: `bun run db:test` e test API — PASS. Prova della migrazione su una copia del DB vero (58 → 42).
- [ ] Step 6: commit.

### Task 2: regole pure

**Files:** `apps/web/src/lib/calc/shopping.ts` (+test), `apps/web/src/features/dispensa/lib/stock.ts` (+test), `pantry.ts` (+test)

**Interfaces — Produces:**
- `measureOf(qty: number | null, unit: string | null): { per: PricePer; amount: number } | null` («Litro» 0.5 → l 0.5; «ml» 500 → l 0.5; «Lavaggio» 80 → lavaggio 80; «Unità»/«pezzi» → pz).
- `type DispensaGroup = Schemas['DispensaGroup']`; `COUNT_UNITS` (valore → etichetta: l «litri», kg «kg», lavaggio «lavaggi», capsula «capsule», rotolo «rotoli», strappo «strappi»).
- `groupSummary(group, variants): { level: Level | null; pieces: number; amount: number | null; needed: boolean; text: string }`: a occhio il livello della voce; a pezzi 0 pezzi = Finito, sotto `lowBelow` (senza: ≤ 1 pezzo) = Poco, sotto `fullFrom` = Medio, poi Tanto (senza `fullFrom` null). `amount` = Σ pezzi × confezione convertita nell'unità della voce (null senza `countUnit`). Testo: «5 pezzi · 4,5 litri · medio».
- `variantsOf(groupId, products)`, `groupSections(groups, products, sections)` → `{ key, title, groups: { group, variants }[] }[]` (voci per nome, varianti ⭐, 💸, marca, confezione); `cheapestIds` per voce + unità; `neededIds(groups, products)` = varianti delle voci che servono.
- `needsCheck` sulle voci. `pantry.ts`: `Pantry { groups, products, links }`, `linkedGroup(pantry, name) → { group, variants } | undefined`, `pantryText(linked)`.
- Tolti: `alternativesOf`, `needsBuyingAll`, `groupStockText`, `sectionGroups`.

- [ ] Steps: test RED (esempi del design: 3×1 l + 1×1 l + 1×500 ml = 4,5 l medio con soglie 4/5; senza soglie 1 pezzo = Poco; «Pacco da 100» non conta nei litri), implementazione, GREEN, commit.

### Task 3: la Dispensa

**Files:** `useDispensa.tsx` (voci: `groups`, `saveGroup`, `updateGroup`, `deleteGroup`; `ReturnFocus` anche `{ groupId }`), `ProductTable.tsx` (voce + varianti), `StockCell.tsx` (livello sulla voce), `RowActions.tsx` + `GroupActions`, `ToCheck.tsx` (voci), `ProductForm.tsx` (menu «Voce» al posto di Nome, Sezione, Come la conti), nuovo `GroupForm.tsx`, routes `dispensa/voce.nuova.tsx`, `dispensa/voce.$id.tsx`, `dispensa/nuovo.tsx` (`?voce=`), `dispensa/index.tsx` («Nuova voce»), `useLeaveProductPage.ts` (anche per la voce); e2e `dispensa-mock.ts` (voci derivate dai prodotti per sezione + nome, o `opts.groups`), le spec Dispensa, nuova `e2e/dispensa-voci.spec.ts`.

- Tabella: `<tbody>` per voce; riga della voce `data-testid="group-row"` `data-group-name` (nome link alla pagina della voce `data-group-link`, «ti serve!», testo di `groupSummary`, menu del livello se a occhio, ⋯ «Azioni per la voce X»: «Aggiungi una variante», «Modifica voce», «Elimina voce»); voce vuota: «Nessuna variante.» + link «Aggiungi una variante». Varianti come oggi (`product-row`, `data-product-name` = titolo, `data-product-link`); la scorta (−1/+1) solo a pezzi. Telefono: titolo della voce, poi le righe compatte.
- Pagina della voce: Nome, Sezione, Come la conti, (a pezzi) Conta in, Poco sotto, Tanto da (`parseNumber`, > 0). Salva → tabella col fuoco sul nome della voce, avviso «Salvata «X».» / «Aggiunta «X».»; conferma uscendo con modifiche.
- [ ] Steps: e2e RED (voce con varianti e totale; nuova voce → variante; soglie che cambiano il livello; livello a occhio sulla voce; elimina voce), implementazione, GREEN (tutte le spec Dispensa), commit.

### Task 4: Volantini e documentazione

**Files:** `usePantry.ts` (legge anche `/groups`), `OffersTable.tsx` (`linkedGroup` → `groupSummary`), `StockInDialog.tsx`/`stockIn.ts` (effetto a occhio dalla voce), `e2e/volantini-mock.ts` + spec che toccano la dispensa, `CLAUDE.md`, memoria.

- [ ] Steps: test RED dove cambia il comportamento («In dispensa: 4,5 litri · medio (3 prodotti)»), implementazione, GREEN, `bun run check`, commit.

Poi: migrazione del DB vero (backup), schermate in sola lettura, revisione finale, merge.
