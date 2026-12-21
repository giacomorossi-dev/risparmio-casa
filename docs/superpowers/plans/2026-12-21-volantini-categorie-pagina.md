# Pagina delle categorie di Volantini — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Sostituire la finestra "Categorie" con la pagina `/volantini/categorie`, che contiene l'elenco compatto, una finestrella di modifica e l'assegnazione a più prodotti con le spunte.

**Architecture:** Logica pura nuova in `lib/categoryProducts.ts` (elenco dei prodotti, filtri, conteggi, assegnazione in blocco). Componenti in `features/volantini/categorie/`: `CategoriesPage`, `CategoryEditor`, `ProductAssigner`. Route `routes/volantini/categorie.tsx` dentro il layout di Volantini. `CategoriesDialog.tsx` sparisce; `CategorySelect` passa in un file suo.

**Tech Stack:** React, TanStack Router, `@rc/ui` (Base UI: Dialog, Popover, Select, Checkbox), lucide-react, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-21-volantini-categorie-pagina-design.md` (e, per dati e regole, `2026-12-21-volantini-categorie-design.md`).

## Global Constraints

- Ramo `feat/volantini-categorie-pagina`; commit con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`; niente push né merge senza chiedere.
- Le modifiche si salvano subito con `changeCategories` di `useVolantini`. API e dati non cambiano.
- Regole del nome come oggi: obbligatorio, al più 40 caratteri (`MAX_CATEGORY_NAME`), unico secondo `sameCategoryName`; messaggio `C'è già una categoria con questo nome.`.
- Testi in italiano; import dai wrapper `@rc/ui/components/<x>`.
- Dentro la finestra di modifica del preset il link "Gestisci le categorie…" non c'è.

## Review Focus

1. Le spunte restano quando si cambia filtro; "Seleziona tutti" spunta solo i visibili (test in Task 3).
2. Una categoria cancellata mentre è il filtro attivo: il filtro torna "Tutte" (test in Task 3).
3. Un prodotto spuntato che sparisce dai preset (rinominato o tolto in un'altra scheda) non riceve categorie (test unitario in Task 1 su `assignMany` con i soli nomi presenti, e nella pagina).
4. Escape nel riquadro delle icone chiude il riquadro, non la finestrella (test in Task 2).
5. Sul telefono (360 px) la pagina non scorre di lato (test in Task 3).

---

### Task 1: Logica dei prodotti per la pagina

**Files:**
- Create: `apps/web/src/features/volantini/lib/categoryProducts.ts`
- Create: `apps/web/src/features/volantini/lib/categoryProducts.test.ts`

**Interfaces:**
- Produces:
  - `presetProducts(presets: readonly Preset[]): string[]`: nomi unici per `productKey` (vince il primo scritto), ordine `localeCompare(…, 'it')`.
  - `type ProductFilter = { text: string; category: string }`, dove `category` vale `'tutte'`, `'nessuna'` o l'id di una categoria.
  - `filterProducts(products: readonly string[], c: ProductCategories, f: ProductFilter): string[]`. Il testo confronta `productKey(nome).includes(productKey(testo))`. Un id che non esiste più vale `'tutte'`.
  - `categoryCounts(products: readonly string[], c: ProductCategories): Map<string, number>`: id → quanti prodotti.
  - `assignMany(c: ProductCategories, names: Iterable<string>, id: string | null): ProductCategories`.

- [ ] **Step 1: Test che falliscono** in `categoryProducts.test.ts`:
  - `presetProducts`: due preset con `Latte`, `latte `, `pasta`, `Burro` danno `['Burro', 'Latte', 'pasta']`.
  - `filterProducts` con testo `'LAT'` dà `['Latte']`.
  - `filterProducts` con `'nessuna'` dà quelli senza categoria; con un id dà i suoi; con un id sparito dà tutti (Review Focus 2).
  - `categoryCounts` dà `{a: 2, p: 1}` per 2 Alimenti e 1 Pulizia, senza chiave per le categorie senza prodotti.
  - `assignMany(c, ['latte', 'burro'], 'a')` assegna entrambi; `assignMany(c, ['latte'], null)` toglie la categoria; le altre assegnazioni restano uguali.
- [ ] **Step 2:** `cd apps/web && bunx vitest run src/features/volantini/lib/categoryProducts.test.ts` → FAIL (modulo mancante).
- [ ] **Step 3:** Implementare. `assignMany` riduce con `assignCategory`.
- [ ] **Step 4:** Stesso comando → PASS.
- [ ] **Step 5:** Commit `feat(volantini): logica della pagina delle categorie`.

### Task 2: Pagina, elenco e finestrella di modifica

**Files:**
- Create: `apps/web/src/routes/volantini/categorie.tsx` (title `Categorie · Volantini · Risparmio Casa`, component `CategoriesPage`)
- Create: `apps/web/src/features/volantini/categorie/CategoriesPage.tsx`
- Create: `apps/web/src/features/volantini/categorie/CategoryEditor.tsx`
- Create: `apps/web/src/features/volantini/components/CategorySelect.tsx` (spostato da `CategoriesDialog.tsx`, stessa API, più `placeholder?: string`)
- Delete: `apps/web/src/features/volantini/components/CategoriesDialog.tsx`
- Modify:
  - `offerte/SearchSetup.tsx`: "Categorie" diventa un link alla pagina (`Button render={<Link to="/volantini/categorie" />} nativeButton={false}`);
  - `offerte/RuleBar.tsx`: niente finestra; nuova prop `manageCategories = true` passata a `RuleEditor`;
  - `offerte/RuleEditor.tsx`: "Gestisci le categorie…" è un `Link` alla pagina, mostrato solo con `manageCategories`;
  - `components/PresetEditor.tsx`: `<RuleBar manageCategories={false} …>`.
- Test: `apps/web/e2e/volantini.spec.ts` (describe `volantini: categorie`)

**Interfaces:**
- Consumes: Task 1 (`presetProducts`, `categoryCounts`); `useVolantini().categories/changeCategories/presets`.
- Produces:
  - `CategoryEditor({ category: ProductCategory | null, open: boolean, onOpenChange(open: boolean): void })`: `null` = nuova. Titolo del dialog: "Nuova categoria" o "Modifica categoria".
  - `CategoriesPage()`: monta il `ProductAssigner` del Task 3 sotto le categorie.

La finestrella `CategoryEditor`:
- Una riga con il pulsante icona (`aria-label` `Icona: <nome dell'icona>`) e il campo "Nome" (`Label` sr-only).
- Il pulsante icona apre un `Popover` con le icone come radio (`aria-label` = nome italiano da `CATEGORY_ICON`). Scegliere un'icona chiude il riquadro.
- Una fila di radio per i colori (`aria-label` = nome con l'iniziale maiuscola).
- In fondo "Cancella" (solo se esiste), "Annulla" e "Salva" (submit).
- "Cancella" mostra sul posto `Cancellare «X»? I suoi prodotti restano senza categoria.` con "Sì, cancella" e "No".
- Una categoria nuova parte da `tag` e dal primo colore non usato.

La pagina:
- In alto il link "Torna a Volantini", poi `h2` "Categorie" con una riga di spiegazione.
- Poi `<ul aria-label="Le tue categorie">`, con righe del tipo: segno, nome, `N prodotti`/`1 prodotto`/`nessun prodotto`, ✎ (`aria-label` `Modifica <nome>`).
- Infine "Nuova categoria" e, senza categorie, "Aggiungi le categorie di esempio".

- [ ] **Step 1: E2e che falliscono.** Riscrivere i test della finestra:
  - "la pagina delle categorie: esempi e conteggi": dal pulsante "Categorie" si arriva a `/volantini/categorie`; "Aggiungi le categorie di esempio" porta a 6 righe; con `byProduct {latte: Alimenti}` la riga Alimenti dice "1 prodotto".
  - "una categoria nuova con nome, icona e colore; un nome già usato non si salva": icona scelta dal riquadro, poi Lavanda, poi Salva; il PUT ha `{name:'Pulizia', icon:'spray-can', color:'lavanda'}`; `pulìzia` dà l'errore e niente PUT in più.
  - "Escape nel riquadro delle icone non chiude la finestrella" (Review Focus 4).
  - "cancellare una categoria la toglie ai prodotti": da Modifica, Cancella, Sì, cancella; il PUT dà `{list:[PULIZIA], byProduct:{}}`; nelle Offerte il chip torna `Rifinisci latte`.
  - "nella finestra del preset la categoria resta anche se il preset si annulla": la parte "Gestisci" diventa `expect(rule.getByRole('link', { name: 'Gestisci le categorie…' })).toHaveCount(0)`; il resto resta.
  - "dall'editor del prodotto «Gestisci le categorie…» porta alla pagina".
  - "due schede": la scheda uno assegna dal chip; la due vede il segno.
- [ ] **Step 2:** `cd apps/web && bun run build && bunx playwright test e2e/volantini.spec.ts -g "categori"` → i test nuovi falliscono.
- [ ] **Step 3:** Implementare file e modifiche sopra.
- [ ] **Step 4:** `bunx biome check --write`, `bunx tsc --noEmit`, build, `bunx playwright test e2e/volantini` → tutto verde.
- [ ] **Step 5:** Commit `feat(volantini): le categorie in una pagina, con una finestrella di modifica`.

### Task 3: Assegnazione a più prodotti

**Files:**
- Create: `apps/web/src/features/volantini/categorie/ProductAssigner.tsx`
- Modify: `categorie/CategoriesPage.tsx` (lo monta)
- Test: `apps/web/e2e/volantini.spec.ts`

**Interfaces:**
- Consumes: Task 1 (`presetProducts`, `filterProducts`, `assignMany`, `ProductFilter`), `CategorySelect`, `CategoryBadge`.

Comportamento:
- `h3` "Prodotti". Strumenti: il campo `Cerca un prodotto`, il `Select` "Mostra" (Tutte / Senza categoria / le categorie) e il pulsante "Seleziona tutti" (spunta i visibili).
- `<ul aria-label="Prodotti">`: ogni riga ha una `Checkbox` (`aria-label` `Scegli <nome>`), il nome e il segno con il nome della categoria, oppure "—".
- Le spunte sono un `Set` di `productKey` e restano cambiando filtro.
- Con almeno una spunta c'è una barra `role="region"`, `aria-label="Prodotti scelti"`, ferma in basso (`sticky bottom-0`). Contiene:
  - `N scelti`;
  - il `Select` "Assegna a", che assegna appena si sceglie;
  - "Togli la categoria";
  - "Annulla la scelta".
- Dopo un'azione si assegna solo ai nomi ancora in `presetProducts` (Review Focus 3), le spunte si tolgono e un `aria-live` dice `3 prodotti in Alimenti` / `1 prodotto in Alimenti` / `Categoria tolta a 3 prodotti`.
- Se il filtro è una categoria che non c'è più, si mostra "Tutte" (Review Focus 2).
- Senza prodotti nei preset: `Nessun prodotto nei preset: aggiungili dalle Offerte.` con un link a `/volantini`. Se un filtro non trova niente: `Nessun prodotto con questi filtri.`.

- [ ] **Step 1: E2e che falliscono:**
  - "assegnare una categoria a più prodotti in un colpo": il preset ha `latte`, `pasta` e un terzo prodotto `burro` (stato preset modificato nel test); si spuntano tutti e 3, poi "Assegna a" → Alimenti. Il PUT ha `byProduct` uguale a `{latte, pasta, burro → Alimenti}`, compare il messaggio `3 prodotti in Alimenti`, le spunte sono tolte e nelle Offerte il chip `latte` ha il segno.
  - "togliere la categoria a più prodotti": parte da tutti in Alimenti; con 2 spuntati e "Togli la categoria" ne resta uno.
  - "le spunte restano cambiando filtro; Seleziona tutti spunta i visibili": spunta `latte`, filtra "Senza categoria", premi "Seleziona tutti", torna a "Tutte". Sono spuntati `latte` più quelli senza categoria, non quelli con categoria (Review Focus 1).
  - "cercare per nome": `PAS` mostra solo `pasta`.
  - "il filtro su una categoria cancellata torna a Tutte" (Review Focus 2).
  - "sul telefono la pagina delle categorie non scorre di lato": 360 px, `scrollWidth <= 360`, con 2 spuntati e la barra visibile (Review Focus 5).
- [ ] **Step 2:** Build e test filtrati → FAIL.
- [ ] **Step 3:** Implementare `ProductAssigner`.
- [ ] **Step 4:** Lint, tipi, build, e2e di Volantini → verde. Foto su PC e telefono da guardare.
- [ ] **Step 5:** Commit `feat(volantini): assegnare una categoria a più prodotti`.

### Task 4: Documentazione e controllo

- [ ] **Step 1:** `CLAUDE.md`, sezione Volantini, riga delle categorie: la pagina `/volantini/categorie` (`categorie/`), la finestrella `CategoryEditor`, l'assegnazione in blocco, il link assente nella finestra del preset. Togliere `CategoriesDialog`.
- [ ] **Step 2:** `bun run check` → `Tasks: 19 successful, 19 total` (portatile in carica).
- [ ] **Step 3:** Commit `docs: CLAUDE.md, pagina delle categorie`.
