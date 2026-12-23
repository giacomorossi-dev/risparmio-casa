# Negozi e prodotti nel riquadro del preset — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Negozi e prodotti di un preset si gestiscono solo nel suo riquadro della pagina Preset, con azioni visibili; un prodotto si aggiunge o modifica con una finestra che chiede tutto; la finestra del preset tiene solo il nome.

**Architecture:** Una finestra del prodotto (`components/ProductDialog.tsx`) che salva da sé nel preset (aggiunge o sostituisce per nome) e ospita il modulo di `RuleEditor`; nel riquadro un elenco di righe (`preset/ProductList.tsx`) e le pillole dei negozi (`preset/ShopList.tsx`) con la finestra "Aggiungi negozi" (`components/ShopsDialog.tsx`, col selettore spostato in `components/RetailerPicker.tsx`). `RuleBar` e il campo "Aggiungi un prodotto" spariscono; `AddProduct` delle Offerte diventa un pulsante che apre la stessa finestra col menu "Preset".

**Tech Stack:** React 19, TanStack Router, shadcn/ui su Base UI (`@rc/ui`), Vitest, Playwright (API mockata in `e2e/volantini-mock.ts`).

**Spec:** `docs/superpowers/specs/2026-12-23-volantini-preset-riquadro-design.md`

## Global Constraints

- Spazi a multipli di 4 px (passi interi Tailwind), componenti dai wrapper `@rc/ui/components/*`, `Dialog`/`AlertDialog` di Base UI; pulsanti con `render` + `nativeButton={false}` se diventano link.
- Nessuna modifica a server, DB o `@rc/dc`: i preset si salvano interi con `updatePreset` / `createPreset` di `useVolantini` (→ `PUT /presets`).
- Testi fissati dalla spec: "Rinomina", "Duplica", "Elimina", "Aggiungi negozi", "Aggiungi un prodotto", "Modifica", "Togli <nome>", "Tolto «<nome>». Rimettilo", "Nuovo prodotto", "Modifica «<nome>»", "Annulla", "Aggiungi", "Salva", "Crea", "Negozi di «<preset>»", "Rinomina «<preset>»", "Mostra tutti i N prodotti", "Mostra meno", "Aggiunto «<nome>» a <preset>.", "Leggo i volantini di tutte le insegne dei preset (ora N): ogni insegna in più allunga la lettura dei volantini nuovi."
- Il messaggio per un nome già nel preset resta `NAME_TAKEN` di `offerte/RuleEditor.tsx`.
- Comandi: lint `bunx biome check --write apps/web/src apps/web/e2e` (dalla radice), tipi `bunx tsc --noEmit`, unitari `bunx vitest run src/features/volantini`, e2e `bun run build && bunx playwright test e2e/volantini` (da `apps/web`).

## Review Focus

1. Modificare un prodotto mentre un'altra scheda ha cambiato il preset: il salvataggio sostituisce il prodotto **per nome di partenza** (`sameRuleName`), non per posizione; se nel frattempo è sparito, lo aggiunge in fondo.
2. "Rimettilo" (prodotto o negozio) dopo che lo stesso nome/negozio è tornato per altra via: non lo duplica.
3. Togliere l'ultimo negozio o l'ultimo prodotto: il riquadro mostra solo il pulsante per aggiungere; le Offerte saltano quel preset senza bloccarsi.
4. Finestra del prodotto dalle Offerte con il menu "Preset": cambiando preset il controllo del nome e l'anteprima passano al nuovo; un preset cancellato mentre la finestra è aperta fa ripiegare sul primo in ordine alfabetico.
5. Esattamente 10 prodotti: nessun "Mostra tutti"; con 11 il pulsante dice 11.

---

### Task 1: La finestra del prodotto e l'elenco dei prodotti nel riquadro

**Files:**
- Create: `apps/web/src/features/volantini/components/ProductDialog.tsx`, `apps/web/src/features/volantini/preset/ProductList.tsx`
- Modify: `apps/web/src/features/volantini/offerte/RuleEditor.tsx` (modulo per la finestra), `apps/web/src/features/volantini/preset/PresetCard.tsx` (al posto di `RuleBar`)
- Test: `apps/web/e2e/volantini.spec.ts`

**Interfaces:**
- Produces:
  - `RuleEditor({ rule: ProductQuery | null, others: readonly ProductQuery[], previewIn: readonly string[] | null, submitLabel: 'Aggiungi' | 'Salva', onSave: (next: ProductQuery) => void, onCancel: () => void })` — senza `onRemove`, "Togli" e `manageCategories`; con `rule === null` "Cosa cercare" segue il nome finché non lo si cambia.
  - `ProductDialog({ open, onOpenChange, presetId, rule, choosePreset?, onSaved?, finalFocus? })`: `presetId: string` (preset di partenza), `rule: ProductQuery | null` (null = nuovo), `choosePreset?: boolean` (menu "Preset", Task 3), `onSaved?: (rule: ProductQuery, preset: Preset) => void`, `finalFocus?` come in `AlertDialogContent`. Salva da sé con `updatePreset`: nuovo → in fondo; modifica → sostituisce quello con `sameRuleName(originale)`, se non c'è più → in fondo. Titolo "Nuovo prodotto" / "Modifica «nome»".
  - `ProductList({ preset }: { preset: Preset })`: righe, "Aggiungi un prodotto", "Rimettilo", prime 10 + "Mostra tutti i N prodotti" / "Mostra meno".

- [ ] **Step 1: Riscrivere i test dei prodotti sul nuovo riquadro**

Nuovi:
- `i prodotti del preset sono righe con Modifica e Togli`: nel riquadro `region 'Spesa' (exact)` la `list 'Prodotti'` ha due `listitem` con testo `/^latte/` e `/^pasta/`; ci sono i pulsanti `Modifica latte` e `Togli latte`; nessun `textbox 'Aggiungi un prodotto'` nella pagina.
- `aggiungere un prodotto chiede tutto in una finestra`: pulsante `Aggiungi un prodotto` → `dialog 'Nuovo prodotto'`; `Nome` = `yogurt` → `Cosa cercare` ha valore `yogurt`; `Cosa cercare` = `yogurt -soia`, `Prezzo massimo` = `1,20`, `Aggiungi` → finestra chiusa, nel `PUT /presets` i prodotti di Spesa sono `[{name:'latte'},{name:'pasta'},{name:'yogurt',expression:'yogurt -soia',maxPrice:1.2}]`, la riga `yogurt` si vede, il fuoco è su `Aggiungi un prodotto`.
- `oltre 10 prodotti, gli altri a richiesta`: Spesa con 12 prodotti `p01`…`p12` → 10 righe; `Mostra tutti i 12 prodotti` → 12 righe e `Mostra meno`; con 10 prodotti nessun `Mostra tutti`.
- `un prodotto aggiunto oltre il decimo si vede`: 10 prodotti, aggiunta `zucchine` → 11 righe visibili.
- `modificando si sostituisce il prodotto con quel nome, anche se l'ordine è cambiato`: apri `Modifica pasta`; nel frattempo (scrittura dal mock con `applyPuts` e `visibilitychange`, come il test "preset che sparisce") i prodotti diventano `[pasta, latte]`; salva `Prezzo massimo` 2 → `[{name:'pasta',maxPrice:2},{name:'latte'}]`.

Riscritti (stessi controlli, nuovi selettori: `Rifinisci X` → `Modifica X`, popover `dialog 'X'` → `dialog 'Modifica «X»'`, campo + Invio → pulsante `Aggiungi un prodotto` + `Nome` + `Aggiungi`): "togliere un prodotto si può annullare…", "una regola con esclusione…", "una regola senza parole da cercare…", "rinominare una regola non cambia cosa cerca", "una regola non si rinomina con il nome di un altro prodotto", "con il nome vuoto l'anteprima…", "un prezzo massimo si scrive con la virgola", "un nome di prodotto già usato non si aggiunge" (nella finestra: `Nome` = `Latte` → `NAME_TAKEN` e `Aggiungi` disabilitato), "la categoria si sceglie anche dal prodotto e lo segue quando si rinomina", "rinominando verso un nome che ha già una categoria…", "due schede: una categoria data in una si vede nell'altra", "l'anteprima di una regola conta nei negozi del suo preset". Al posto di "dall'editor del prodotto «Gestisci le categorie…» porta alla pagina": `la finestra del prodotto non ha Togli né Gestisci le categorie`.

- [ ] **Step 2: Lanciare i test e vederli fallire**

Run: `cd apps/web && bun run build && bunx playwright test e2e/volantini -g "righe con Modifica|chiede tutto|oltre 10|oltre il decimo|anche se l'ordine|Togli né Gestisci" --reporter=line`
Expected: FAIL (non c'è il pulsante "Aggiungi un prodotto", né "Modifica latte").

- [ ] **Step 3: `RuleEditor` per la finestra, `ProductDialog`, `ProductList`, e `PresetCard` che usa `ProductList`**

Riga: `CategoryBadge` (se c'è), nome in grassetto, in piccolo `cerca «…»` (solo se `expression` dice altro dal nome) e `fino a …` (`euro`), poi `Modifica` (ghost sm, matita, `aria-label="Modifica <nome>"`) e la × (`aria-label="Togli <nome>"`). "Rimettilo" come oggi in `RuleBar` (stessa logica di `restore`). `PresetEditor` continua a usare `RuleBar` fino al Task 2.

- [ ] **Step 4: Tutti i test di Volantini**

Run: `cd apps/web && bunx tsc --noEmit && bunx vitest run src/features/volantini && bun run build && bunx playwright test e2e/volantini --reporter=line`
Expected: PASS (i test della finestra del preset con i prodotti, che il Task 2 riscrive, possono ancora passare: la finestra non cambia qui).

- [ ] **Step 5: Commit**

`git add -A apps/web && git commit -m "feat(volantini): prodotti del preset in righe, aggiunti e modificati in una finestra"`

### Task 2: Negozi nel riquadro e finestra del preset solo per il nome

**Files:**
- Create: `apps/web/src/features/volantini/components/RetailerPicker.tsx` (spostato da `PresetEditor.tsx`, con `CatalogInfo`), `apps/web/src/features/volantini/components/ShopsDialog.tsx`, `apps/web/src/features/volantini/preset/ShopList.tsx`
- Modify: `components/PresetEditor.tsx` (solo nome), `preset/PresetCard.tsx` (Rinomina, `ShopList`), `preset/PresetsPage.tsx` (fuoco dopo la creazione)
- Delete: `apps/web/src/features/volantini/offerte/RuleBar.tsx` (nessuno lo usa più)
- Test: `apps/web/e2e/volantini.spec.ts`

**Interfaces:**
- Consumes: `ProductList` (Task 1).
- Produces:
  - `RetailerPicker({ value: string[], onChange: (slugs: string[]) => void })`, `CatalogInfo` (come oggi).
  - `ShopsDialog({ open, onOpenChange, preset }: { open: boolean; onOpenChange: (o: boolean) => void; preset: Preset })`: titolo "Negozi di «nome»", `RetailerPicker` sulla bozza, `CatalogInfo`, l'avviso con `shopCount(presets, { id: preset.id, retailers: bozza })`, Annulla / Salva (salva tutta la scelta con `updatePreset`); fuoco iniziale sulla ricerca.
  - `ShopList({ preset }: { preset: Preset })`: pillole logo + nome + × (`Togli <nome>`), "Aggiungi negozi", "Tolto «nome». Rimettilo".
  - `PresetEditor({ open, presetId, onClose, onCreated? })`: `onCreated?: (preset: Preset) => void`; solo "Nome"; titolo "Nuovo preset" / "Rinomina «nome»"; pulsante "Crea" / "Salva".
  - `PresetCard({ preset, onEdit, onDelete, focusShops? })`: `onEdit` apre "Rinomina"; `focusShops?: boolean` mette il fuoco su "Aggiungi negozi" una volta.

- [ ] **Step 1: Test**

Nuovi:
- `i negozi si tolgono dal riquadro e si rimettono`: `Togli Lidl` nel riquadro Spesa → PUT `retailers: ['conad']`, testo `Tolto «Lidl».`; `Rimettilo` → PUT `['conad','lidl']`.
- `Aggiungi negozi apre la scelta dei negozi del preset`: preset con solo `conad`; `Aggiungi negozi` → `dialog 'Negozi di «Spesa»'`, ricerca a fuoco, l'avviso `ora 2` dopo aver scelto Lidl, `Salva` → PUT `['conad','lidl']`; con `Annulla` nessun PUT.
- `la finestra del preset chiede solo il nome`: `Rinomina` → `dialog 'Rinomina «Spesa»'` con il solo `textbox 'Nome'` (nessun `Cerca un negozio da aggiungere`, nessun `Aggiungi un prodotto`); `Nome` = `Settimana`, `Salva` → PUT con `name: 'Settimana'`, negozi e prodotti invariati.
- `togliendo l'ultimo negozio resta Aggiungi negozi`: preset con solo `conad`, `Togli Conad` → nel riquadro nessuna pillola, c'è `Aggiungi negozi`.

Riscritti: "crea un preset" (solo nome `Frutta`, `Crea` → PUT con `{name:'Frutta', retailers:[], products:[]}`, nessun PUT di settings, fuoco su `Aggiungi negozi` del riquadro `Frutta`), "nuovo preset dalla pagina", "senza preset la pagina invita a crearne uno", "Invio nella ricerca dei negozi aggiunge il primo, senza chiudere", "aggiungendo o togliendo un negozio il fuoco torna alla ricerca dei negozi", "i negozi suggeriti sono solo negozi, anche cercando", "l'elenco delle insegne si aggiorna dall'editor del preset", "l'avviso dice quante insegne si leggono", "aggiungendo un negozio legge i volantini solo a salvataggio finito", "la finestra del preset non ha più Elimina e Duplica" (diventa parte di "chiede solo il nome") — tutti dalla finestra "Aggiungi negozi" o "Rinomina". Ogni `getByRole('button', { name: 'Modifica' })` che apriva la finestra del preset diventa `Rinomina` o `Aggiungi negozi`. Tolti: "rifinire una regola nell'editor del preset non chiude la finestra", "nella finestra del preset la categoria resta anche se il preset si annulla" (la finestra non ha più prodotti).

- [ ] **Step 2: Vederli fallire**

Run: `cd apps/web && bun run build && bunx playwright test e2e/volantini -g "si tolgono dal riquadro|Aggiungi negozi apre|chiede solo il nome|ultimo negozio|crea un preset" --reporter=line`
Expected: FAIL.

- [ ] **Step 3: Implementare** (`RetailerPicker` spostato senza cambiarlo; "Rimettilo" dei negozi con la stessa regola dei prodotti: non rimette un negozio già tornato)

- [ ] **Step 4: Tutti i test di Volantini**

Run: `cd apps/web && bunx tsc --noEmit && bunx vitest run src/features/volantini && bun run build && bunx playwright test e2e/volantini --reporter=line`
Expected: PASS.

- [ ] **Step 5: Commit**

`git add -A apps/web && git commit -m "feat(volantini): negozi nel riquadro del preset, finestra solo per il nome"`

### Task 3: Aggiungere dalle Offerte con la finestra, e documentazione

**Files:**
- Modify: `apps/web/src/features/volantini/offerte/AddProduct.tsx` (pulsante + `ProductDialog`), `components/ProductDialog.tsx` (menu "Preset"), `CLAUDE.md`
- Test: `apps/web/e2e/volantini.spec.ts`

**Interfaces:**
- Consumes: `ProductDialog` (Task 1) con `choosePreset`.
- Produces: `AddProduct({ filterPreset }: { filterPreset: string | null })` invariato fuori.

- [ ] **Step 1: Test**

- Riscritto `aggiungere un prodotto lo mette nel preset scelto`: con `TWO_PRESETS`, filtro `Preset: discount`; `Aggiungi un prodotto` → `dialog 'Nuovo prodotto'` con `combobox 'Preset'` su `discount`; `Nome` = `caffè` (ce l'ha discount) → `NAME_TAKEN` e `Aggiungi` disabilitato; scegliendo `spesa` l'errore sparisce; `Nome` = `yogurt`, preset `discount`, `Aggiungi` → nel PUT solo discount ha `yogurt`; avviso `Aggiunto «yogurt» a discount.`
- `con un preset solo la finestra non chiede il preset`: `combobox 'Preset'` assente nella finestra.
- `il preset della finestra sparito ripiega sul primo`: finestra aperta su `discount`, l'altra scheda lo cancella (mock + `visibilitychange`) → il menu mostra il primo in ordine alfabetico e `Aggiungi` salva lì.
- Aggiornato "preset e categorie si gestiscono dall'intestazione…": nelle Offerte c'è il `button 'Aggiungi un prodotto'`, nessun `textbox`.

- [ ] **Step 2: Vederli fallire**

Run: `cd apps/web && bun run build && bunx playwright test e2e/volantini -g "lo mette nel preset scelto|non chiede il preset|ripiega sul primo|dall'intestazione" --reporter=line`
Expected: FAIL.

- [ ] **Step 3: Implementare e aggiornare `CLAUDE.md`** (sezione Volantini: punto Preset — riquadro con Rinomina/Duplica/Elimina, negozi e prodotti con le loro finestre, finestra del preset solo nome; punto Categorie — togliere "Gestisci le categorie…" nell'editor del prodotto e la frase sulla finestra del preset)

- [ ] **Step 4: Tutto**

Run: `cd apps/web && bunx tsc --noEmit && bunx vitest run src/features/volantini && bun run build && bunx playwright test --reporter=line`
Expected: PASS.

- [ ] **Step 5: Commit**

`git add -A apps/web CLAUDE.md && git commit -m "feat(volantini): dalle Offerte un prodotto si aggiunge con la finestra"`
