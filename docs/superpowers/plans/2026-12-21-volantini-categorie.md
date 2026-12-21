# Categorie dei prodotti di Volantini — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Categorie dei prodotti (nome, icona Lucide, colore pastello), assegnate per nome ai prodotti dei preset, salvate nel DB, usate come raggruppamento nelle Offerte e come sottogruppi negli scontrini della Lista.

**Architecture:** Logica pura in `@rc/dc/model` (`product-categories.ts`); una riga jsonb per utente (`volantini_categories`) letta in `GET /state` e scritta intera da `PUT /categories`; nel web un saver in più in `useVolantini`, una finestra "Categorie", la scelta nel `RuleEditor`, il raggruppamento `categoria` in `offerSections` e i sottogruppi in `ShoppingTab`.

**Tech Stack:** TypeScript (Node 26, TS cancellabile), Drizzle + Postgres, Hono zod-openapi, React + Base UI (`@rc/ui`), lucide-react, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-21-volantini-categorie-design.md`

## Global Constraints

- Ramo `feat/volantini-categorie`; commit con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; niente push né merge senza chiedere.
- Solo sintassi TS cancellabile in `packages/dc` e `services/api` (niente `enum`, `namespace`, parameter properties).
- Il DB di sviluppo ha dati veri: `bun run db:backup` prima di migrarlo; i test usano solo `risparmiocasa_test`.
- Testi dell'interfaccia in italiano, inline come il resto di Volantini.
- Le app importano i componenti dal wrapper `@rc/ui/components/<x>`, mai da `components/ui/`.
- Chiave del prodotto: `foldWords(nome).join(' ')` (la normalizzazione di `sameRuleName`).
- Limiti: al più 50 categorie, nome 1–40 caratteri (dopo `trim`), al più 5.000 assegnazioni.
- Ordine: categorie alfabetiche (`localeCompare(…, 'it')`), "Senza categoria" in fondo. Niente ordine dei reparti.
- Senza nessuna categoria creata, Offerte e Lista restano come oggi.
- Scegliere una categoria si salva subito, anche dentro `PresetEditor`.

## Review Focus

1. Rinomina verso un nome che ha già un'altra categoria: resta quella del nome nuovo (test in Task 1).
2. Categoria cancellata mentre ci sono voci in lista o assegnazioni rimaste: "Senza categoria", nessun errore (test in Task 1 e Task 6).
3. Vista salvata `categoria` ma nessuna categoria rimasta: si vede "per prodotto" (test in Task 5).
4. Nomi uguali a meno di maiuscole/accenti ("Pulizia", "pulìzia"): rifiutati da finestra e API (test in Task 2 e Task 4).
5. Voci di lista senza `query` (vecchie): "Senza categoria" (test in Task 1 e Task 6).

---

### Task 1: Modello delle categorie

**Files:**
- Create: `packages/dc/src/model/product-categories.ts`
- Create: `packages/dc/src/model/product-categories.test.ts`
- Modify: `packages/dc/src/model/index.ts` (export)

**Interfaces:**
- Produces:
  - `CATEGORY_COLORS = ['rosa','pesca','albicocca','limone','menta','salvia','acqua','cielo','pervinca','lavanda','sabbia','grigio'] as const`, `type CategoryColor`
  - `CATEGORY_ICONS`, `type CategoryIcon`: questi nomi kebab-case di Lucide (verificati in lucide-react 1.90.0), in quest'ordine: `tag, shopping-basket, carrot, apple, banana, cherry, grape, citrus, salad, beef, drumstick, ham, fish, egg, milk, croissant, wheat, sandwich, pizza, soup, cooking-pot, utensils, cookie, candy, cake-slice, ice-cream-cone, popcorn, snowflake, coffee, cup-soda, glass-water, beer, wine, baby, dog, cat, paw-print, spray-can, washing-machine, brush-cleaning, sparkles, droplets, bath, shower-head, toilet, pill, heart-pulse, shirt, house, lightbulb, battery, package, gift, leaf, flower`
  - `MAX_CATEGORIES = 50`, `MAX_CATEGORY_NAME = 40`, `MAX_CATEGORY_ASSIGNMENTS = 5000`
  - `interface ProductCategory { id: string; name: string; icon: CategoryIcon; color: CategoryColor }`
  - `interface ProductCategories { list: ProductCategory[]; byProduct: Record<string, string> }`
  - `NO_CATEGORIES: ProductCategories`
  - `productKey(name: string): string`
  - `sameCategoryName(a: string, b: string): boolean` (stessa normalizzazione)
  - `categoryOf(c: ProductCategories, productName: string | undefined): ProductCategory | null` (id inesistente → null)
  - `assignCategory(c, productName: string, id: string | null): ProductCategories`
  - `renameProduct(c, from: string, to: string): ProductCategories`
  - `upsertCategory(c, cat: ProductCategory): ProductCategories` (sostituisce per id, altrimenti aggiunge)
  - `removeCategory(c, id: string): ProductCategories` (toglie anche le assegnazioni a quell'id)
  - `sortedCategories(list: readonly ProductCategory[]): ProductCategory[]`
  - `groupByCategory<T>(items: readonly T[], productNameOf: (t: T) => string | undefined, c: ProductCategories): { category: ProductCategory | null; items: T[] }[]` — gruppi alfabetici, `null` in fondo, ordine delle voci invariato, gruppi vuoti assenti
  - `EXAMPLE_CATEGORIES: Omit<ProductCategory, 'id'>[]` — Alimenti (`carrot`, `menta`), Bevande (`cup-soda`, `cielo`), Surgelati (`snowflake`, `acqua`), Pulizia casa (`spray-can`, `lavanda`), Igiene personale (`droplets`, `rosa`), Animali (`paw-print`, `albicocca`)

- [ ] **Step 1: Test che falliscono** in `product-categories.test.ts`:
  - `productKey('Pane-Integrale ') === productKey('pane integrale')`; `sameCategoryName('Pulizia', 'pulìzia') === true`.
  - `assignCategory` poi `categoryOf` con nome scritto diverso trova la categoria; `assignCategory(c, 'latte', null)` la toglie.
  - `categoryOf` con id non più nella lista → `null`; `categoryOf(c, undefined)` → `null`.
  - `renameProduct`: `'latte'`→`'latte intero'` porta la categoria e lascia quella di `'latte'`; se `'latte intero'` ne ha già un'altra resta quella (Review Focus 1); senza categoria su `from` non cambia niente.
  - `removeCategory` toglie la categoria e le assegnazioni a lei, non le altre.
  - `upsertCategory` sostituisce per id e aggiunge un id nuovo in fondo.
  - `groupByCategory`: con voci di "Pulizia casa", "Alimenti", senza categoria e con `productNameOf` che dà `undefined` → `[Alimenti, Pulizia casa, null]`, ogni gruppo con le voci nell'ordine di partenza (Review Focus 2, 5).
  - `EXAMPLE_CATEGORIES` ha 6 voci con icone in `CATEGORY_ICONS` e colori in `CATEGORY_COLORS`.

- [ ] **Step 2:** `cd packages/dc && bunx vitest run src/model/product-categories.test.ts` → FAIL (modulo mancante).
- [ ] **Step 3:** Implementare `product-categories.ts` (usa `foldWords` di `rules.ts`) ed esportarlo da `index.ts`.
- [ ] **Step 4:** Stesso comando → PASS; poi `bunx vitest run` in `packages/dc` → tutto verde.
- [ ] **Step 5:** Commit `feat(volantini): modello delle categorie dei prodotti`.

### Task 2: Database e API

**Files:**
- Modify: `packages/db/src/schema.ts` (tabella `volantiniCategories`), Create: migrazione `0010_volantini_categorie.sql` (con `drizzle-kit generate --name volantini_categorie`, da `packages/db`)
- Modify: `services/api/src/modules/volantini/user-data.ts` (`VolantiniState.categories`, `loadState`, `saveCategories`)
- Modify: `services/api/src/modules/volantini/schemas.ts`, `router.ts`
- Test: `services/api/src/modules/volantini/user-data.test.ts`
- Regenerate: `services/api/openapi.json`, `packages/api-client/src/schema.gen.ts`

**Interfaces:**
- Consumes: Task 1 (`ProductCategories`, `CATEGORY_ICONS`, `CATEGORY_COLORS`, limiti, `sameCategoryName`, `NO_CATEGORIES`)
- Produces: tabella `volantini_categories(user_id uuid pk → users on delete cascade, list jsonb not null default '[]', by_product jsonb not null default '{}', updated_at timestamptz)`; `saveCategories(db: Executor, userId: string, c: ProductCategories): Promise<void>` (un `INSERT … ON CONFLICT`); `GET /api/volantini/state` → `{ …, categories: ProductCategories }`; `PUT /api/volantini/categories` body `ProductCategories` → 204 / 400; schemi `VolantiniProductCategorySchema`, `VolantiniProductCategoriesSchema` (openapi name `VolantiniProductCategories`).

- [ ] **Step 1: Test che falliscono** in `user-data.test.ts`:
  - "un utente nuovo ha uno stato vuoto" si aspetta anche `categories: { list: [], byProduct: {} }` (aggiornare anche "preset, impostazioni e lista salvati si rileggono uguali").
  - `PUT /categories` valido → 204 e `GET /state` le rilegge uguali; un secondo PUT sostituisce.
  - 400 per: id doppi; nomi `'Pulizia'` e `'pulìzia'` (Review Focus 4); icona `'razzo'`; colore `'nero'`; nome `'  '`; nome di 41 caratteri; 51 categorie; `byProduct` che punta a un id assente.
  - `isEmpty` resta vero con sole categorie salvate.
- [ ] **Step 2:** `cd services/api && bunx vitest run src/modules/volantini/user-data.test.ts` → FAIL (se `TEST_DATABASE_URL` manca i test si saltano: avviare `docker compose up -d --wait postgres`).
- [ ] **Step 3:** Schema + migrazione; `bun run db:test` per rigenerare il DB di test con la migrazione.
- [ ] **Step 4:** `saveCategories`, `loadState` (riga assente → `NO_CATEGORIES`), schemi zod con i refine sopra (nomi confrontati con `sameCategoryName`, `byProduct` al più `MAX_CATEGORY_ASSIGNMENTS` chiavi), route `PUT /categories` come `settingsRoute`.
- [ ] **Step 5:** Stesso test → PASS; `bunx vitest run src/modules/volantini` → verde.
- [ ] **Step 6:** `cd services/api && bun run scripts/emit-openapi.ts && cd ../../packages/api-client && bun run generate`; `bunx tsc --noEmit` in `services/api` e `apps/web` → 0 errori.
- [ ] **Step 7:** DB di sviluppo: `bun run db:backup`, poi `cd packages/db && bun --env-file=../../.env run db:migrate` → la tabella esiste (`\d volantini_categories`).
- [ ] **Step 8:** Commit `feat(volantini): categorie dei prodotti nel DB e nell'API`.

### Task 3: Stato nel web e finto server delle e2e

**Files:**
- Modify: `apps/web/src/features/volantini/lib/useVolantini.tsx`
- Modify: `apps/web/e2e/volantini-mock.ts` (stato `categories`, `PUT /categories`, `applyPuts`)
- Test: `apps/web/e2e/volantini.spec.ts` (test sotto, gira dopo il Task 4 insieme alla UI; qui basta che le e2e esistenti restino verdi)

**Interfaces:**
- Consumes: Task 1, Task 2 (`PUT /api/volantini/categories`, `state.categories`)
- Produces in `Volantini`: `categories: ProductCategories`; `changeCategories(update: (prev: ProductCategories) => ProductCategories): void` (salva subito, conta come cambiamento locale, annuncia alle altre schede); il saver `savers.categories` è atteso da `refresh()`; `SaveKey` include `'categories'`.

- [ ] **Step 1:** Aggiungere `categories` a `useSavedState`/`useSavers`/`applyState`/`disarm`/`refresh` seguendo esattamente `settings`.
- [ ] **Step 2:** Mock: `Mock.state.categories` (predefinito `{ list: [], byProduct: {} }`), `PUT /categories` → 204 e, con `applyPuts`, aggiorna lo stato.
- [ ] **Step 3:** `cd apps/web && bunx tsc --noEmit && bun run build && bunx playwright test e2e/volantini` → tutte verdi come prima.
- [ ] **Step 4:** Commit `feat(volantini): le categorie nello stato del web`.

### Task 4: Gestione e scelta delle categorie

**Files:**
- Create: `apps/web/src/features/volantini/components/categoryIcons.ts` (`CATEGORY_ICON: Record<CategoryIcon, LucideIcon>`)
- Create: `apps/web/src/features/volantini/components/CategoryBadge.tsx` (`CategoryBadge({ category, withName?, className? })`: icona in un cerchio `bg/fg` del colore; `null` → icona `tag` grigia con "Senza categoria")
- Create: `apps/web/src/features/volantini/components/CategoriesDialog.tsx`
- Modify: `apps/web/src/features/volantini/volantini.css` (variabili `--vl-cat-<colore>-bg/-fg`, chiaro e `.dark`; contrasto testo ≥ 4,5:1)
- Modify: `offerte/SearchSetup.tsx` (pulsante "Categorie" nella riga Prodotti), `offerte/RuleEditor.tsx` (campo "Categoria"), `offerte/RuleBar.tsx` (icona della categoria nel chip; rinomina → `renameProduct`)
- Test: `apps/web/e2e/volantini.spec.ts`

**Interfaces:**
- Consumes: Task 1, Task 3 (`categories`, `changeCategories`)
- Produces: `CategoryBadge`, `CategoriesDialog({ open, onOpenChange })`, `categoryStyle(color: CategoryColor): CSSProperties`.

Comportamento della finestra "Categorie" (titolo "Categorie"):
- elenco alfabetico; ogni categoria: segno, nome, "Modifica", "Cancella" (conferma "Cancellare «X»? I suoi prodotti restano senza categoria.").
- "Nuova categoria" e "Modifica" aprono lo stesso modulo: "Nome", griglia "Icona" (radio con `aria-label` = nome dell'icona), fila "Colore" (radio con nome del colore), "Salva"/"Annulla"; nome vuoto, oltre 40 o già usato (`sameCategoryName`) → errore e niente salvataggio; il primo colore libero e l'icona `tag` come partenza.
- nessuna categoria → testo breve e "Aggiungi le categorie di esempio".
- sezione "Prodotti": i nomi unici (per `productKey`) dei prodotti di tutti i preset, alfabetici, ognuno con un `Select` (`aria-label` "Categoria di <nome>") con "Nessuna" e le categorie.
- `RuleEditor`: `Select` "Categoria" (Nessuna + categorie) che salva subito con `assignCategory`, e il link "Gestisci le categorie…" che apre la finestra.
- `RuleChip`: se il prodotto ha una categoria, il suo `CategoryBadge` piccolo prima del nome.
- Rinominare un prodotto nel `RuleEditor` chiama `changeCategories(c => renameProduct(c, vecchio, nuovo))`.

- [ ] **Step 1: E2e che falliscono:**
  - "categorie di esempio e assegnazione dalla finestra": apre "Categorie", aggiunge gli esempi (6 voci), sceglie "Alimenti" per «latte» nella sezione Prodotti; il chip di «latte» mostra il segno; il PUT `/categories` inviato ha `byProduct.latte` = id di Alimenti.
  - "una categoria nuova con nome, icona e colore; un nome già usato non si salva": crea "Pulizia"; un'altra "pulìzia" → errore "C'è già una categoria con questo nome." (Review Focus 4).
  - "la categoria si sceglie anche dal prodotto e lo segue quando si rinomina": dal chip «latte» → Categoria = Alimenti; rinomina «latte» in «latte intero» → il chip mantiene il segno.
  - "cancellare una categoria la toglie ai prodotti": conferma; il chip non ha più il segno.
  - "due schede: una categoria creata in una si vede nell'altra" (con `applyPuts`).
- [ ] **Step 2:** Build + `bunx playwright test e2e/volantini.spec.ts -g categori` → FAIL.
- [ ] **Step 3:** Implementare file e modifiche sopra.
- [ ] **Step 4:** `bunx biome check --write`, `bunx tsc --noEmit`, build, e2e Volantini → verdi; screenshot della finestra su PC e telefono, controllati a occhio.
- [ ] **Step 5:** Commit `feat(volantini): crea e assegna le categorie dei prodotti`.

### Task 5: Offerte raggruppate per categoria

**Files:**
- Modify: `apps/web/src/features/volantini/lib/offerTable.ts` (+ test), `lib/offerView.ts` (+ test), `offerte/OfferFilters.tsx`, `offerte/OffersTable.tsx`, `offerte/OfferteTab.tsx`
- Test: `lib/offerTable.test.ts`, `lib/offerView.test.ts`, `e2e/volantini.spec.ts`

**Interfaces:**
- Consumes: Task 1 (`categoryOf`, `sortedCategories`), Task 3
- Produces: `Grouping = 'ricerca' | 'negozio' | 'categoria'`; `offerSections(groups, grouping, sort, categories: ProductCategories)`; `Section.category?: ProductCategory | null` (impostato solo per `categoria`); `parseOfferView` accetta `'categoria'`.

- [ ] **Step 1: Test che falliscono:**
  - `offerTable.test.ts` "per categoria: una sezione per categoria in ordine alfabetico, Senza categoria in fondo, voci di più ricerche insieme" (ricerche `latte`→Alimenti, `pril`→Pulizia casa, `pane` senza → `['Alimenti', 'Pulizia casa', 'Senza categoria']`, titolo della sezione = nome della categoria o "Senza categoria").
  - `offerView.test.ts`: `'{"grouping":"categoria","sort":"prezzo"}'` → `categoria`.
  - e2e "raggruppa per categoria" (stato con categorie e assegnazioni): pulsante "Categoria" presente, sezioni con i titoli giusti e la colonna Negozio; senza categorie il pulsante non c'è.
  - e2e "una vista per categoria salvata senza categorie si vede per prodotto" (localStorage `rc:volantini:offerte` = categoria, stato senza categorie → sezioni `latte`, `pasta`) (Review Focus 3).
- [ ] **Step 2:** Vitest + e2e mirate → FAIL.
- [ ] **Step 3:** Implementare: in `OfferteTab` `grouping` effettivo = `'ricerca'` se `categories.list` è vuota; `OfferFilters` mostra "Categoria" solo con categorie; `SectionTitle` mostra `CategoryBadge` per le sezioni di categoria; colonna Negozio presente per `ricerca` e `categoria`; conteggio "N prodotti" per `categoria`.
- [ ] **Step 4:** Vitest web + e2e Volantini → verdi.
- [ ] **Step 5:** Commit `feat(volantini): le Offerte si raggruppano anche per categoria`.

### Task 6: Lista della spesa per categoria

**Files:**
- Modify: `apps/web/src/features/volantini/lista/ShoppingTab.tsx`
- Test: `apps/web/e2e/volantini.spec.ts`

**Interfaces:**
- Consumes: Task 1 (`groupByCategory`), Task 4 (`CategoryBadge`)

- [ ] **Step 1: E2e che falliscono:**
  - "nello scontrino le voci sono raggruppate per categoria": stato con LATTE (`query: 'latte'`→Alimenti), un detersivo (`query: 'pril'`→Pulizia casa) e PANE senza `query`, stesso negozio → dentro lo scontrino Conad le intestazioni "Alimenti", "Pulizia casa", "Senza categoria" in quest'ordine, ognuna con le sue voci (Review Focus 2, 5).
  - "senza categorie lo scontrino è come prima": nessuna intestazione di categoria.
  - "sul telefono si vedono le intestazioni" (390×844).
- [ ] **Step 2:** Build + e2e mirate → FAIL.
- [ ] **Step 3:** In `Receipt`: con `categories.list.length > 0`, `groupByCategory(items, i => i.query, categories)`; ogni gruppo ha un'intestazione piccola (`CategoryBadge` con nome, `h4`) e la sua `<ul>`; senza categorie la `<ul>` di oggi. Totali, "da prendere", "Ho fatto la spesa" invariati.
- [ ] **Step 4:** E2e Volantini → verdi.
- [ ] **Step 5:** Commit `feat(volantini): nella Lista le voci per categoria`.

### Task 7: Documentazione e controllo completo

**Files:**
- Modify: `CLAUDE.md` (sezione Volantini: categorie, tabella, route, `product-categories.ts`, finestra, raggruppamento, Lista)

- [ ] **Step 1:** Aggiornare `CLAUDE.md`.
- [ ] **Step 2:** `bun run check` dalla radice → "Tasks: 19 successful, 19 total" (portatile in carica: la prova di velocità misura il tempo di CPU).
- [ ] **Step 3:** Commit `docs: CLAUDE.md, categorie dei prodotti`.
