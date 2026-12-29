# Dispensa: nomi, categorie e pagina — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Categorie della Dispensa con icona, colore e ordine; parole Categoria/Prodotto/Marca; pagina in una colonna con le marche a richiesta.

**Architecture:** `dispensa_sections` prende icona, colore, posizione (migrazione 0021) e l'API un riordino. Icone, pastelli e finestrella della categoria diventano comuni ai Volantini. La pagina si riscrive in schede per categoria con una riga per prodotto; i nomi cambiano solo nell'interfaccia e negli indirizzi.

**Tech Stack:** Drizzle, Hono zod-openapi, React 19, TanStack Router, shadcn Base UI, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-29-dispensa-sistemazione-design.md`

## Global Constraints

- Parole nell'interfaccia: Categoria / Prodotto / Marca; mai «sezione», «voce», «variante».
- Nel codice restano `section`, `group`, `product` (= categoria, prodotto, marca).
- Icone e colori: `CATEGORY_ICONS`, `CATEGORY_COLORS` di `@rc/dc/model`.
- Spaziature a multipli di 4 px; pulsanti spenti col fuoco: `focusableWhenDisabled` + `aria-disabled:opacity-50`; import dai wrapper `@rc/ui/components/<x>`.
- Le parti non compaiono né spariscono secondo i dati (filtri e categorie vuote restano).

## Review Focus

1. Riordino con un'altra scheda che ha aggiunto o tolto una categoria: 409, la pagina rilegge, niente ordine a metà.
2. Il fuoco dopo ↑/↓: resta sul pulsante premuto della stessa categoria, anche all'estremità.
3. Tornando dalla pagina di una marca (salvata o annullata) la riga del suo prodotto è aperta e il fuoco sul suo link.
4. Ricerca e «Ti servono» insieme; una categoria senza risultati lo dice e resta.
5. Volantini: la finestrella delle categorie, il segno e i colori uguali a prima.

---

### Task 1: Categorie nel DB e nell'API

**Files:** `packages/db/src/schema.ts`, `packages/db/src/migrations/0021_dispensa_categorie.sql` (+ meta), `services/api/src/modules/dispensa/{schemas,router}.ts`, test `services/api/src/modules/dispensa/router.categorie.test.ts`.

**Interfaces — Produces:** `DispensaSection { id, name, icon: CategoryIcon, color: CategoryColor, position: number, createdAt }`; `POST /sections {name, icon?, color?}` (in fondo, `position` = max+1); `PATCH /sections/{id} {name?, icon?, color?}` (almeno uno); `PUT /sections/order {ids: uuid[]}` → 200 con l'elenco in ordine, 409 se gli id non sono esattamente quelli dell'utente; `GET /sections` per `position`, poi nome.

- [ ] Test (RED): `GET` ordina per posizione; `POST` mette in fondo con `package`/`grigio` di partenza e accetta icona e colore; icona o colore sconosciuti → 400; `PATCH` solo il colore lascia il nome; `PUT /order` riordina; `PUT /order` con un id in meno, in più o d'un altro utente → 409 e nulla cambia.
- [ ] Colonne `icon text not null default 'package'`, `color text not null default 'grigio'`, `position integer not null default 0`; migrazione generata con `db:generate` più l'aggiornamento dei dati (posizioni alfabetiche per utente, icona e colore delle 8 categorie vere come nello spec).
- [ ] Route e schemi; GREEN; `bun run --cwd services/api typecheck`; rigenera `packages/api-client` (`schema.gen.ts`).
- [ ] Commit `feat(dispensa): categorie con icona, colore e ordine nel DB e nell'API`.

### Task 2: Icone, pastelli e finestrella della categoria comuni

**Files:** crea `apps/web/src/components/category/{categoryIcons.ts,categoryStyle.ts,CategoryEditorDialog.tsx}` e `apps/web/src/styles/categories.css` (importato da `__root`); sposta il blocco `--vl-cat-*` da `volantini.css` rinominandolo `--cat-*`; `features/volantini/components/{categoryIcons.ts,CategoryBadge.tsx}` e `categorie/CategoryEditor.tsx` usano quelli comuni.

**Interfaces — Produces:** `CATEGORY_ICON` (stesso contenuto), `categoryStyle(color)`, `CategoryEditorDialog({ title, titleClassName?, initial: {name, icon, color}, open, onOpenChange, finalFocus, nameError: (name) => string | null, onSave: (look) => void })`.

- [ ] Sposta senza cambiare comportamento; la finestra dei Volantini diventa un involucro (`useVolantini`, `NAME_TAKEN`, `upsertCategory`).
- [ ] Verifica: `bunx vitest run src/features/volantini` e `bunx playwright test e2e/volantini-categorie*.spec.ts` (dopo `bun run build`) verdi.
- [ ] Commit `refactor(categorie): icone, colori e finestrella comuni a tutto il sito`.

### Task 3: La finestra «Categorie» della Dispensa

**Files:** `features/dispensa/lib/{stock.ts,useDispensa.tsx}`, crea `components/CategoriesDialog.tsx`, elimina `SectionsDialog.tsx`, `routes/dispensa/index.tsx`, `e2e/dispensa-mock.ts`, test `lib/stock.test.ts`, crea `e2e/dispensa-categorie.spec.ts`.

**Interfaces — Consumes:** Task 1 API, Task 2 `CategoryEditorDialog`, `categoryStyle`, `CATEGORY_ICON`. **Produces:** `groupSections` in ordine di `position`, con `section` (la categoria o null) in ogni `GroupSection`; `useDispensa().updateSection(id, Partial<{name, icon, color}>)`, `createSection({name, icon, color})`, `reorderSections(ids: string[]): Promise<boolean>` (subito in pagina, poi `PUT`; un rifiuto rilegge).

- [ ] Test unitario (RED→GREEN): `groupSections` segue `position`, non il nome.
- [ ] e2e (RED→GREEN): la finestra elenca in ordine; ↓ su Cucina la mette seconda e la pagina cambia; il fuoco resta su ↓ di Cucina; ↑ della prima è spento ma col fuoco; Nuova categoria con icona e colore scelti va in fondo; Modifica cambia nome e colore; Elimina chiede conferma con «I suoi N prodotti restano, senza categoria.»; nome già usato → «C'è già una categoria con questo nome.».
- [ ] Commit `feat(dispensa): la finestra Categorie, con icona, colore e ordine`.

### Task 4: Le parole nuove e gli indirizzi

**Files:** `routes/dispensa/` (rinomina: `voce.nuova.tsx`→`prodotto.nuovo.tsx`, `voce.$id.tsx`→`prodotto.$id.tsx` (il prodotto), `prodotto.$id.tsx`→`marca.$id.tsx`, `nuovo.tsx`→`marca.nuova.tsx` con `?prodotto=`), `components/{GroupForm,ProductForm,GroupActions,RowActions,ToCheck,StockInDialog,formParts}.tsx`, `lib/{useLeavePage.ts,pantry.ts}`, `ProductTable.tsx` (solo testi e link), e2e `dispensa-*.spec.ts`, `volantini.spec.ts`, test `lib/pantry.test.ts`.

**Interfaces — Produces:** link e `navigate` ai nuovi indirizzi; `pantryText` «… (2 marche)».

- [ ] Test (RED→GREEN): `pantryText` con due marche dice «(2 marche)»; gli e2e cercano i testi nuovi (Nuovo prodotto, Aggiungi una marca a X, Modifica prodotto, Nuova marca, «Questo prodotto non c’è più.», «Questa marca non c’è più.», «Nuovo prodotto «X»» in Metti in dispensa) e gli indirizzi nuovi.
- [ ] Commit `feat(dispensa): Categoria, Prodotto e Marca al posto di sezione, voce e variante`.

### Task 5: La pagina in una colonna

**Files:** riscrive `components/ProductTable.tsx` (schede per categoria, `ProductRow`, marche a richiesta), crea `components/DispensaFilters.tsx`, `routes/dispensa/index.tsx`, `lib/stock.ts` (`matchesSearch(row, q)`), `CLAUDE.md`, e2e `dispensa-*.spec.ts`, test `lib/stock.test.ts`.

**Interfaces — Consumes:** Task 3 `groupSections` con la categoria, Task 4 indirizzi. **Produces:** `matchesSearch(row: GroupRow, q: string): boolean` (nome del prodotto o marche, senza maiuscole né accenti); righe `data-testid="group-row"` con `data-group-name`, pulsante «Mostra marche e prezzi di X» (`aria-expanded`), marche `data-testid="product-row"`.

- [ ] Test unitario (RED→GREEN): `matchesSearch` trova «svelto» nella marca e «detergente» nel nome, ignora accenti.
- [ ] e2e (RED→GREEN): una colonna, testata della categoria col nome e «N prodotti · N ti servono»; una marca sola → −1/+1 nella riga; più marche → «2 marche: Svelto, Dexal» e −1/+1 dentro, aperte; «Ti servono» lascia i finiti e dice «Niente che ti serve qui.» nelle categorie senza; la ricerca «dexal» trova Detergente piatti; «Da controllare» mostra l'elenco con «Va bene così»; tornando da una marca la riga è aperta col fuoco sul link.
- [ ] Adatta gli e2e esistenti (aprire le marche prima di cercarle).
- [ ] CLAUDE.md (sezione Dispensa: parole, mappa dei nomi del codice, categorie, pagina, indirizzi) e memoria.
- [ ] `bun run check` verde. Commit `feat(dispensa): la pagina in una colonna, una riga per prodotto`.
