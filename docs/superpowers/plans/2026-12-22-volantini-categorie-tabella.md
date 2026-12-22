# Categorie e prodotti in una data table — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rifare `/volantini/categorie` per centinaia di prodotti: un pannello delle categorie che filtra e una data table shadcn dei prodotti, entrambi con scorrimento interno; sul telefono un menu e un drawer.

**Architecture:**
- La pagina (`CategoriesPage`) tiene il filtro di categoria e lo passa al pannello e alla tabella.
- Il pannello (`CategoryPanel`) è lo stesso componente sul computer, a sinistra, e sul telefono, dentro un `Drawer`.
- La tabella (`ProductsTable`) riceve i prodotti già filtrati da `filterProducts`. TanStack Table 9 gestisce ordinamento, spunte e righe; le spunte sono indicizzate per `productKey` e restano tra un filtro e l'altro.

**Tech Stack:** React 19, TanStack Router, `@tanstack/react-table` 9.3.5, shadcn base-nova (Base UI 1.9), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-22-volantini-categorie-tabella-design.md`

## Global Constraints

- Ramo `feat/volantini-categorie-tabella`. Commit con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. A fine lavoro merge in main e push (regola del proprietario).
- Al più **25 categorie** (`MAX_CATEGORIES = 25`).
- Componenti shadcn solo con la CLI (`cd packages/ui && bunx shadcn@latest add <x>`), variante base. Ogni primitivo in `components/ui/` ha il suo wrapper in `components/<x>.tsx`. Le app importano solo dai wrapper.
- `@tanstack/react-table` `^9.3.5` in `apps/web`.
- Niente pagine nella tabella: scorre nel suo riquadro, con l'intestazione ferma.
- Computer = `lg` in su; telefono = sotto `lg`. Pannello e controlli del telefono si alternano col CSS (`hidden lg:flex` / `lg:hidden`), niente hook.
- Testi:
  - `Cancellare «X»? I suoi prodotti restano senza categoria.` / `Sì, cancella`;
  - `N scelti` (`1 scelto`), `Assegna a…`, `Togli la categoria`, `Annulla la scelta`;
  - `N prodotti in X` / `Categoria tolta a N prodotti`.

## Review Focus

1. **Spunta dell'intestazione con la ricerca attiva.** "Tutti" spunta solo le righe visibili; togliendola si tolgono solo quelle, e le spunte nascoste restano (test in Task 3).
2. **Ordinamento per categoria discendente.** I prodotti senza categoria restano in fondo (test in Task 3).
3. **Clic sulla casella di una riga.** Cambia la spunta una volta sola: il clic non deve risalire alla riga e annullarsi (test in Task 3).
4. **Categoria del filtro cancellata o modificata da Drawer o menu.** Il filtro torna a "Tutti"; aprire Modifica dal drawer lo chiude prima della finestrella (test in Task 2).
5. **Telefono a 360 px con nomi lunghi.** Né la pagina né il drawer scorrono di lato (test in Task 2 e Task 3).

---

### Task 1: Al più 25 categorie

**Files:**
- Modify: `packages/dc/src/model/product-categories.ts:85` (`MAX_CATEGORIES = 25`)
- Test: `services/api/src/modules/volantini/user-data.test.ts:257-268` (51 → 26: `'26 categorie'`)
- Test: `apps/web/e2e/volantini.spec.ts`, nuovo test `con 25 categorie non si può crearne un'altra`

- [ ] **Step 1:** Cambiare il test dell'API in `length: 26` / `'26 categorie'`. Aggiungere l'e2e: lo stato ha 25 categorie (`cat-0`…`cat-24`), si apre `/volantini/categorie` e `getByRole('button', { name: 'Nuova categoria' })` ha `toHaveCount(0)`.
- [ ] **Step 2:** `cd services/api && bunx vitest run src/modules/volantini/user-data.test.ts` → FAIL (26 accettate); e2e → FAIL.
- [ ] **Step 3:** `MAX_CATEGORIES = 25`.
- [ ] **Step 4:** Stessi comandi → PASS.
- [ ] **Step 5:** Commit `feat(volantini): al più 25 categorie`.

### Task 2: Pannello delle categorie, layout a due colonne, drawer sul telefono

**Files:**
- shadcn: `scroll-area`, `dropdown-menu`, `alert-dialog`, `drawer` (+ wrapper in `packages/ui/src/components/`)
- Modify: `apps/web/src/features/volantini/lib/categoryProducts.ts`. Esporta `ALL_PRODUCTS = 'tutte'` e `WITHOUT_CATEGORY = 'nessuna'`, già usate da `filterProducts`.
- Create: `apps/web/src/features/volantini/categorie/CategoryPanel.tsx`
- Create: `apps/web/src/features/volantini/categorie/CategoryFilter.tsx`
- Modify: `categorie/CategoriesPage.tsx`, `categorie/CategoryEditor.tsx` (via "Cancella" e la sua conferma), `categorie/ProductAssigner.tsx` (prop `filter: string` al posto del suo "Mostra")
- Test: `apps/web/e2e/volantini.spec.ts`

**Interfaces:**
- Produces:
  - `CategoryPanel({ products: readonly string[]; filter: string; onFilter(f: string): void; onEdit(c: ProductCategory | null): void; onDelete(c: ProductCategory): void })`:
    - `nav aria-label="Categorie"` con pulsanti `aria-pressed`: `Tutti`, `Senza categoria`, poi le categorie ordinate, ognuno col suo numero;
    - per ogni categoria un `DropdownMenu` con trigger `aria-label="Azioni per <nome>"` e voci `Modifica`, `Cancella`;
    - sotto, `Nuova categoria` (solo sotto 25) e, senza categorie, `Aggiungi le categorie di esempio`;
    - la lista scorre in una `ScrollArea`.
  - `CategoryFilter({ value: string; onChange(f: string): void })`: `Select` con `aria-label="Categoria"`, voci `Tutti`, `Senza categoria`, le categorie.
- Pagina:
  - Sul computer, griglia `lg:grid-cols-[16rem_1fr]` con pannello e tabella alti uguali e fissi.
  - Sotto `lg`, `CategoryFilter` più il pulsante `Categorie`, che apre un `Drawer` con lo stesso `CategoryPanel`. Scegliere un filtro, Modifica, Cancella o Nuova chiude il drawer prima.
  - Cancella apre un `AlertDialog` con il testo dei Global Constraints.
  - Il filtro di una categoria che non c'è più vale `Tutti`.
  - Dopo una cancellazione il focus va su "Nuova categoria" (oppure sul titolo, se il pulsante non c'è).

- [ ] **Step 1: E2e che falliscono.** Aggiornare quelli esistenti sulla pagina:
  - "Modifica X" diventa: menu `Azioni per X`, poi voce `Modifica`;
  - il filtro "Mostra" diventa il pulsante del pannello;
  - la cancellazione passa dal menu all'`alertdialog`.

  Nuovi test:
  - "il pannello filtra la tabella e mostra i conteggi": "Alimenti 2", "Senza categoria 1", "Tutti 3"; premendo Alimenti si vedono 2 prodotti e il pulsante ha `aria-pressed=true`.
  - "la finestrella di modifica non ha più Cancella".
  - "sul telefono il filtro è un menu e le categorie stanno in un drawer": a 360 px il `nav` del pannello non è visibile, c'è il combobox `Categoria`. `Categorie` apre il drawer; `Azioni per Alimenti` → `Modifica` chiude il drawer e apre la finestrella; con una categoria di 40 caratteri nel drawer `scrollWidth <= 360`.
- [ ] **Step 2:** `cd apps/web && bun run build && bunx playwright test e2e/volantini -g categori` → i nuovi falliscono.
- [ ] **Step 3:** `cd packages/ui && bunx shadcn@latest add scroll-area dropdown-menu alert-dialog drawer`, wrapper per ciascuno; poi implementare i componenti e la pagina.
- [ ] **Step 4:** Biome, `bunx tsc --noEmit`, build, `bunx playwright test e2e/volantini` → verde. Foto del computer e del telefono (anche il drawer) da guardare.
- [ ] **Step 5:** Commit `feat(volantini): pannello delle categorie e drawer sul telefono`.

### Task 3: La data table dei prodotti

**Files:**
- shadcn: `input-group`, `button-group` (+ wrapper). `bun add @tanstack/react-table@^9.3.5` in `apps/web`.
- Create: `apps/web/src/features/volantini/categorie/ProductsTable.tsx`
- Delete: `apps/web/src/features/volantini/categorie/ProductAssigner.tsx`
- Modify: `components/CategoryBadge.tsx`, nuova prop opzionale `nameClassName?: string` (sul telefono il nome è `sr-only`); `categorie/CategoriesPage.tsx`
- Test: `apps/web/e2e/volantini.spec.ts`

**Interfaces:**
- Consumes: Task 2 (`filter`, `ALL_PRODUCTS`, `WITHOUT_CATEGORY`), Task 1 di ieri (`filterProducts`, `assignMany`).
- Produces: `ProductsTable({ products: readonly string[]; filter: string })`. Righe `{ key: string; name: string; category: ProductCategory | null }`, `getRowId: (r) => r.key`.
  - **Funzioni di TanStack:** `tableFeatures({ rowSelectionFeature, rowSortingFeature, sortedRowModel: createSortedRowModel() })`, definite fuori dal componente.
  - **Colonne:**
    - spunta: intestazione `aria-label="Scegli tutti i prodotti visibili"`, con `indeterminate`; casella di riga `aria-label="Scegli <nome>"`;
    - `Prodotto`: ordinata con `localeCompare(…, 'it')`;
    - `Categoria`: il valore è il nome o `undefined`, con `sortUndefined: 'last'`.
  - **Ordinamento:** si parte da `Prodotto` A→Z. Le intestazioni sono pulsanti, con `aria-sort` sul `th`.
  - **Spunte:** `rowSelection` controllato, in stato della tabella. Sopravvive ai filtri, perché le righe nascoste non sono nei dati. Un prodotto sparito dai preset viene tolto, come oggi.
  - **Riquadro:**
    - in alto la ricerca (`InputGroup` con la lente, `aria-label="Cerca un prodotto"`) e `N prodotti`;
    - poi `Table aria-label="Prodotti"` in un contenitore che scorre, con il `thead` sticky;
    - in fondo, fuori dallo scorrimento, una `ButtonGroup` con `N scelti`, il `Select` `Assegna a`, `Togli la categoria` e `Annulla la scelta`. Senza spunte è spenta. Il messaggio dell'azione sta in un `aria-live`.
  - **Riga:** toccarla cambia la spunta; il clic sulla casella non risale alla riga.
  - **Vuoti:** senza prodotti nei preset l'`Empty` di `@rc/ui` con il link alle Offerte (testo di oggi). Con filtri senza risultati: `Nessun prodotto con questi filtri.` in una riga della tabella.

- [ ] **Step 1: E2e che falliscono.**
  - Gli helper passano a `table = getByRole('table', { name: 'Prodotti' })`, con le righe in `table.locator('tbody tr')`.
  - I test esistenti di assegnazione, rimozione, ricerca, spunte che restano, prodotto sparito e telefono si adattano.

  Nuovi test:
  - "la spunta in testa sceglie tutti i visibili e appare a metà" (Review Focus 1): si cerca `la`, si spunta la casella in testa → `2 scelti`, poi si toglie la ricerca; con un solo prodotto spuntato a mano la casella in testa ha `aria-checked="mixed"`.
  - "ordinare per categoria; senza categoria in fondo in entrambi i versi" (Review Focus 2): ordine delle righe dopo uno e due clic su `Categoria`.
  - "toccare una riga la spunta; la casella cambia una volta sola" (Review Focus 3).
  - "300 prodotti: la tabella scorre dentro e la pagina non si allunga": con 300 nomi `prodotto 001…`, `document.documentElement.scrollHeight < 2200` e il contenitore della tabella ha `scrollHeight > clientHeight`.
- [ ] **Step 2:** Build e test filtrati → FAIL.
- [ ] **Step 3:** CLI shadcn, dipendenza, `ProductsTable`, `nameClassName`, pagina.
- [ ] **Step 4:** Biome, tipi, build, e2e di Volantini → verde. Foto del computer (300 prodotti), del telefono e del tema scuro.
- [ ] **Step 5:** Commit `feat(volantini): i prodotti in una data table`.

### Task 4: Documentazione e controllo

- [ ] **Step 1:** In `CLAUDE.md`, nel paragrafo delle categorie:
  - al più 25 categorie;
  - pannello (`CategoryPanel`, drawer sul telefono);
  - data table (`ProductsTable`, TanStack Table 9, senza pagine);
  - Cancella dal menu con `AlertDialog`.
- [ ] **Step 2:** `bun run check` → `Tasks: 19 successful, 19 total`.
- [ ] **Step 3:** Commit `docs: CLAUDE.md, categorie in una data table`.
