# Preset in una sezione loro — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** I preset si gestiscono in una pagina loro (`/volantini/preset`); le Offerte cercano in tutti i preset insieme, con il riferimento al preset e un filtro; la scheda Volantini mostra i preset di ogni insegna e lo stesso filtro.

**Architecture:** Logica pura nuova in `lib/presetScope.ts` (preset di un prodotto o di un'insegna, preset nel filtro, nomi cercati, unione delle risposte, conteggio delle insegne). La ricerca diventa una richiesta per preset (`useSearch.start` prende un elenco, `SearchState.results` tiene la risposta di ogni preset). Il provider perde il preset attivo; la pagina dei preset riusa `RuleBar` e `PresetEditor`; l'elenco comune (`PaneItem`) prende una nota sotto il titolo.

**Tech Stack:** React 19, TanStack Router, shadcn/Base UI (`@rc/ui`), Vitest, Playwright e2e (API finta in `apps/web/e2e/volantini-mock.ts`).

**Spec:** `docs/superpowers/specs/2026-12-23-volantini-preset-sezione-design.md`

## Global Constraints

- Riferimento e filtro per preset **solo con due o più preset**; con uno solo la pagina è come prima (senza "Cosa cerco").
- Preset sempre in ordine alfabetico (`localeCompare(…, 'it')`).
- Lo stesso prodotto (nome, `sameRuleName`) in due preset è **una voce sola**; il nome è l'identità.
- **Una ricerca per preset**, mandate insieme; una che fallisce fa fallire la ricerca, come oggi.
- Il filtro per preset **non si ricorda** (stato della pagina, parte da "Tutti"); un preset scelto che sparisce vale "Tutti".
- La finestra del preset resta com'è (nome, negozi, prodotti, Duplica, Elimina con la sua conferma); niente Cancella sul riquadro.
- Testo dell'avviso, esatto: «Leggo i volantini di tutte le insegne dei preset (ora N): ogni insegna in più allunga la lettura dei volantini nuovi.» (N = insegne diverse di tutti i preset, con quelle della bozza al posto di quelle salvate del preset che si modifica.)
- `activePresetId` resta nel DB e nelle impostazioni salvate così com'è; l'interfaccia non lo legge né lo scrive più.
- Lista, Acquisti, Categorie e API non cambiano.
- Italiano in tutta l'interfaccia; commenti nuovi in italiano come i file vicini.

## Review Focus

1. Lo stesso nome in due preset con parole diverse (`expression`): ogni preset cerca con la **sua** regola nei **suoi** negozi; nelle Offerte una voce sola con le offerte di entrambe le ricerche — e un negozio di un preset non mostra offerte trovate solo dalla regola dell'altro.
2. Un preset senza negozi o senza prodotti accanto a uno valido: la ricerca parte per quello valido, nessun messaggio di blocco; il blocco solo se **nessun** preset è cercabile.
3. Una delle ricerche per preset fallisce: errore e "Riprova la ricerca", le offerte di prima restano sotto.
4. Il preset scelto nel filtro viene cancellato (da questa o da un'altra scheda): si torna a "Tutti" senza pagina vuota.
5. "Aggiungi un prodotto" nelle Offerte con due preset: finisce nel preset del menu, e solo lì; un nome che quel preset ha già non si aggiunge (lo stesso nome nell'altro preset sì).

---

### Task 1: Logica dei preset (`presetScope.ts`)

**Files:**
- Create: `apps/web/src/features/volantini/lib/presetScope.ts`
- Test: `apps/web/src/features/volantini/lib/presetScope.test.ts`

**Interfaces:**
- Produces:
  - `sortedPresets(presets: readonly Preset[]): Preset[]`
  - `scopedPresets(presets: readonly Preset[], id: string | null): Preset[]` — tutti (in ordine) se `id` è null o non c'è più; altrimenti quello solo.
  - `presetsOfProduct(presets: readonly Preset[], name: string): Preset[]` — in ordine, quelli con una regola `sameRuleName`.
  - `presetsOfShop(presets: readonly Preset[], slug: string | undefined | null): Preset[]`
  - `presetsText(presets: readonly Preset[]): string` — nomi separati da ", ".
  - `searchedNames(presets: readonly Preset[]): string[]` — i nomi dei prodotti, preset in ordine e regole nel loro ordine, un nome una volta (`sameRuleName`, vince il primo).
  - `shopCount(presets: readonly Preset[], edited: { id: string | null; retailers: readonly string[] }): number`
  - `type PresetResult = { presetId: string; flyers: Flyer[] }`
  - `mergeResults(results: readonly PresetResult[], presetIds: ReadonlySet<string>): Flyer[]` — solo i risultati di quei preset; lo stesso volantino (`url`) una volta, con i prodotti di tutti senza doppioni (stessi `name`, `page`, `price`, `query` → uno).

- [ ] **Step 1: Write the failing tests** in `presetScope.test.ts`, con due preset `SUP = {id:'s', name:'Supermercati', retailers:['coop','conad'], products:[{name:'latte'},{name:'gelato'}]}` e `DIS = {id:'d', name:'Discount', retailers:['lidl','conad'], products:[{name:'Latte'},{name:'caffè'}]}` (completare `createdAt`/`updatedAt`):
  - `sortedPresets([SUP, DIS])` → nomi `['Discount','Supermercati']`.
  - `scopedPresets([SUP, DIS], null)` e `scopedPresets([SUP, DIS], 'sparito')` → `['Discount','Supermercati']`; `scopedPresets([SUP, DIS], 's')` → `['Supermercati']`.
  - `presetsOfProduct([SUP, DIS], 'LATTE')` → `['Discount','Supermercati']`; `'caffe'` → `['Discount']`.
  - `presetsOfShop([SUP, DIS], 'conad')` → entrambi; `'coop'` → `['Supermercati']`; `undefined` → `[]`.
  - `presetsText([DIS, SUP])` → `'Discount, Supermercati'`.
  - `searchedNames([SUP, DIS])` → `['Latte','caffè','gelato']`.
  - `shopCount([SUP, DIS], {id:'s', retailers:['coop']})` → 3 (coop, lidl, conad); `shopCount([SUP, DIS], {id:null, retailers:['md']})` → 4.
  - `mergeResults`: due risultati con lo stesso volantino `url:'u1'` (prodotti `{name:'Latte 1 l', page:2, price:1, query:'latte'}` in entrambi, più `{name:'Caffè', page:3, price:3, query:'caffè'}` solo in `d`) e un volantino `u2` solo in `s`: con `{'s','d'}` → 2 volantini, `u1` con 2 prodotti; con `{'d'}` → solo `u1`, 2 prodotti; con `{'s'}` → `u1` (1 prodotto) e `u2`.

- [ ] **Step 2: Run, expect FAIL**

Run: `cd apps/web && bunx vitest run src/features/volantini/lib/presetScope.test.ts`
Expected: FAIL, modulo `./presetScope.ts` mancante.

- [ ] **Step 3: Implement** le funzioni dell'Interfaces block in `presetScope.ts` (`sameRuleName` da `@rc/dc/model`).

- [ ] **Step 4: Run, expect PASS** (stesso comando).

- [ ] **Step 5: Commit**

```bash
git add apps/web/src/features/volantini/lib/presetScope.ts apps/web/src/features/volantini/lib/presetScope.test.ts
git commit -m "feat(volantini): logica dei preset insieme (filtro, riferimenti, unione delle ricerche)"
```

### Task 2: Una ricerca per preset, niente preset attivo

**Files:**
- Modify: `apps/web/src/features/volantini/lib/search.ts`, `search.test.ts`, `useSearch.ts`, `searchBlocker.ts`, `searchBlocker.test.ts`, `useVolantini.tsx`
- Modify (solo per compilare, il comportamento nuovo arriva nel Task 4): `offerte/OfferteTab.tsx`, `offerte/SearchSetup.tsx`, `components/PresetEditor.tsx`, `offerte/RuleBar.tsx`, `offerte/RuleEditor.tsx`
- Modify: `apps/web/e2e/volantini-mock.ts` (`searchFor` riceve anche `retailers`; opzione nuova `failSearch?: (body) => boolean` → 500)
- Test: `apps/web/e2e/volantini.spec.ts`

**Interfaces:**
- Consumes: Task 1 (`PresetResult`, `sortedPresets`).
- Produces:
  - `SearchState { phase; results: PresetResult[]; error }` (via `flyers` e `notDownloaded`); `finished(results: PresetResult[]): SearchState`.
  - `useSearch(client).start(requests: PresetSearchRequest[], opts?)`, `PresetSearchRequest = SearchRequest & { presetId: string }`; le richieste insieme (`Promise.all`); una risposta non ok o un'eccezione → `failed`.
  - `searchBlocker(presets: readonly Preset[], catalog, downloaded: number | null): string | null` — nell'ordine: nessun preset → `'Crea un preset'`; errori del catalogo come oggi; nessun preset con negozi noti → `'I preset non hanno negozi'`; nessun preset con negozi noti **e** prodotti → `'I preset non hanno prodotti'`; `downloaded === 0` → `'Nessun volantino ancora letto per questi negozi'`.
  - `Volantini` (contesto): tolti `active`, `activeId`, `selectPreset`, `activeFlyers`; `previewRule(rule: ProductQuery, retailers: readonly string[]): Promise<number | null>` (null senza negozi noti o senza volantini letti di quei negozi); `downloaded` conta i volantini letti di tutte le insegne dei preset; `startSearch()` manda una richiesta per ogni preset con negozi noti e prodotti; `createPreset` non rende attivo nulla; `updatePreset`/`removePreset` non azzerano la ricerca (la ripete la ricerca dal vivo).
  - `RuleBar`: `previewable?: boolean` diventa `previewIn?: readonly string[] | null` (null/assente = niente anteprima); `RuleEditor` lo riceve e lo passa a `previewRule`.

- [ ] **Step 1: Write the failing tests**
  - `search.test.ts`: adattare i test di `finished`/`started` a `results`; nuovo: `started(stateWithResults, true).results` è lo stesso elenco.
  - `searchBlocker.test.ts`: riscrivere con `presets`: `[]` → `'Crea un preset'`; `[senzaNegozi, conNegoziEProdotti]` con `downloaded: 2` → `null`; `[senzaNegozi]` → `'I preset non hanno negozi'`; `[conNegoziSenzaProdotti]` → `'I preset non hanno prodotti'`; `downloaded: 0` → il messaggio dei volantini.
  - e2e `volantini.spec.ts`, nuovo `describe('Volantini: preset insieme')` con fixture `TWO_PRESETS` = Spesa (`conad`; latte, pasta) e Discount (`lidl`; latte con `expression: 'latte -soia'`, caffè) e `searchFor` che risponde **dal corpo**: per ogni negozio del corpo, un volantino con i prodotti del corpo trovati in quel negozio (Conad: «Latte di soia» per latte, «Pasta 500 g»; Lidl: «Latte intero 1 l», «Caffè 250 g»):
    - `'cerca in tutti i preset, ognuno nei suoi negozi'`: due richieste a `/search` (contarle nel mock), una con `retailers` = conad e prodotti latte, pasta; l'altra lidl con latte (`expression: 'latte -soia'`) e caffè.
    - `'un preset senza negozi non blocca la ricerca degli altri'`: Spesa senza negozi → nessun testo «I preset non hanno negozi», compare l'offerta del caffè.
    - `'una ricerca che fallisce lo dice e si può riprovare'`: `failSearch` per il corpo con lidl → testo «La ricerca non è riuscita» e pulsante «Riprova la ricerca».

- [ ] **Step 2: Run, expect FAIL**

Run: `cd apps/web && bunx vitest run src/features/volantini/lib/search.test.ts src/features/volantini/lib/searchBlocker.test.ts`
Expected: FAIL (tipi e firme nuove mancanti).
Run: `cd apps/web && bun run build > /dev/null && bunx playwright test e2e/volantini -g "preset insieme"`
Expected: FAIL (una sola richiesta, del preset attivo).

- [ ] **Step 3: Implement** le interfacce sopra. In `OfferteTab` per ora: righe da `mergeResults(results, tutti gli id)`, nomi da `searchedNames(presets)`, chiave della ricerca dal vivo da tutti i preset e la località; `useShownFlyers` diventa `useShownResults()` (tiene le ultime `results` finite, senza preset). `SearchSetup` e `PresetEditor` per ora: il primo preset in ordine al posto dell'attivo (sparisce nel Task 3/4); `PresetEditor` passa `previewIn={draft.retailers}`.

- [ ] **Step 4: Run, expect PASS** i due comandi dello Step 2, poi `bunx playwright test e2e/volantini` per intero.
Expected: tutto verde, salvo i test che scelgono il preset dal menu «Preset» (spariscono nel Task 4): segnarli in una `Ruling:` e adattarli lì.

- [ ] **Step 5: Commit**

```bash
git add -A apps/web
git commit -m "feat(volantini): una ricerca per preset, niente più preset attivo"
```

### Task 3: La pagina Preset e l'avviso

**Files:**
- Create: `apps/web/src/features/volantini/preset/PresetsPage.tsx`, `apps/web/src/features/volantini/preset/PresetCard.tsx`
- Modify: `apps/web/src/routes/volantini/preset.tsx` (da rimando a pagina, `title` «Preset · Volantini · Risparmio Casa»), `components/VolantiniHeader.tsx` (link «Preset» nella riga sotto il titolo), `components/PresetEditor.tsx` (avviso), `routes/volantini/index.tsx` (la finestra non si monta più qui)
- Delete: `apps/web/src/features/volantini/offerte/SearchSetup.tsx` (le righe Negozi/Prodotti passano in `PresetCard`)
- Test: `apps/web/e2e/volantini.spec.ts`

**Interfaces:**
- Consumes: Task 1 (`sortedPresets`, `shopCount`), Task 2 (`RuleBar previewIn`).
- Produces: route `/volantini/preset`; `PresetCard({ preset, onEdit })` (`section` con `aria-label` = nome del preset); `PresetsPage` monta `PresetEditor`.

- [ ] **Step 1: Write the failing tests** (e2e, nuovo `describe('Volantini: pagina Preset')`):
  - `'il link Preset porta alla pagina, che mostra un riquadro per preset'`: da `/volantini` link «Preset» → URL `/volantini/preset`; con `TWO_PRESETS` regioni «Discount» poi «Spesa» (in quest'ordine), ognuna con i suoi negozi e i pulsanti dei prodotti; link «Torna a Volantini».
  - `'nuovo preset dalla pagina'`: «Nuovo preset» → finestra «Nuovo preset», nome «Bevande», Salva → regione «Bevande» e PUT `/presets` con 2 preset.
  - `"l'anteprima di una regola conta nei negozi del suo preset"`: sulla pagina, aprire latte nel riquadro Discount → la richiesta di anteprima a `/search` ha `retailers` = lidl.
  - `"l'avviso dice quante insegne si leggono"`: aprire Modifica su Spesa, testo esatto dell'avviso con N=2 (conad, lidl); aggiungere un negozio nella bozza → N=3.
  - `'senza preset la pagina invita a crearne uno'`: `presets: []` → pulsante «Crea il primo preset».
  - Spostare qui i test della finestra e delle regole che oggi partono da «Cosa cerco» (`'togliere un prodotto si può annullare…'`, le regole con esclusione/rinomina/anteprima, `"rifinire una regola nell'editor del preset…"`, crea/duplica/elimina, focus dei negozi, categorie dall'editor del prodotto, `"nella finestra del preset la categoria resta…"`, `'sul telefono i negozi del preset hanno anche il nome'`): stesso corpo, `page.goto('/volantini/preset')` e i pulsanti «Modifica»/«Nuovo preset» della pagina.

- [ ] **Step 2: Run, expect FAIL**

Run: `cd apps/web && bun run build > /dev/null && bunx playwright test e2e/volantini -g "pagina Preset"`
Expected: FAIL (`/volantini/preset` rimanda a `/volantini`).

- [ ] **Step 3: Implement** la pagina (in cima «Torna a Volantini» come `CategoriesPage`, titolo «Preset», «Nuovo preset»; i riquadri in `sortedPresets`; vuoto: la spiegazione di oggi delle Offerte + «Crea il primo preset» + link all'importazione), il riquadro (nome, «Modifica», righe Negozi e Prodotti di `SearchSetup`, `RuleBar previewIn={preset.retailers}`, link «Categorie»), il link nell'intestazione, l'avviso nella finestra sotto i negozi (`text-muted-foreground text-sm`, `shopCount(v.presets, { id: preset?.id ?? null, retailers: draft.retailers })`).

- [ ] **Step 4: Run, expect PASS** il comando dello Step 2, poi `bunx playwright test e2e/volantini`.
Expected: verde, salvo i test delle Offerte che il Task 4 adatta (segnati nel ledger).

- [ ] **Step 5: Commit**

```bash
git add -A apps/web
git commit -m "feat(volantini): pagina Preset, con l'avviso sulle insegne da leggere"
```

### Task 4: Offerte di tutti i preset, con riferimento e filtro

**Files:**
- Create: `apps/web/src/features/volantini/offerte/AddProduct.tsx`
- Modify: `offerte/OfferteTab.tsx`, `offerte/OfferFilters.tsx`, `offerte/OffersTable.tsx`, `components/GroupPanes.tsx` (`PaneItem.note?: string`, sotto il titolo, `text-muted-foreground text-xs`, troncata)
- Test: `apps/web/e2e/volantini.spec.ts`

**Interfaces:**
- Consumes: Task 1 (`scopedPresets`, `presetsOfProduct`, `presetsOfShop`, `presetsText`, `searchedNames`, `mergeResults`), Task 2 (`results`, `searchBlocker`), Task 3 (route `/volantini/preset`).
- Produces: `PaneItem.note?: string | undefined` (anche per il Task 5); `OfferFilters` con `presets: readonly Preset[]`, `preset: string | null`, `onPreset(id: string | null)` (il menu «Preset» solo con ≥2: voce «Tutti» più un preset per voce); `AddProduct()` (campo «Aggiungi un prodotto», menu «in <preset>» con ≥2 preset, link «Gestisci i preset» e «Categorie»).

- [ ] **Step 1: Write the failing tests** (e2e, nel `describe('Volantini: preset insieme')`):
  - `'le offerte di tutti i preset, una voce per prodotto'`: con `TWO_PRESETS` l'elenco a sinistra ha latte, pasta, caffè (latte una volta); sotto latte la nota «Discount, Spesa», sotto caffè «Discount»; il gruppo latte mostra «Latte intero 1 l» (Lidl) e «Latte di soia» (Conad) — il soia viene dalla regola di Spesa, che non esclude la soia.
  - `'il filtro per preset restringe ai suoi prodotti e negozi'`: Preset → Discount: elenco latte, caffè; nel gruppo latte solo Lidl; Preset → Tutti torna come prima.
  - `'un preset scelto nel filtro che sparisce riporta a Tutti'`: scelto Discount, un'altra scheda salva i preset senza Discount (rilettura come in `useOtherTabs`: usare il mock `state` e l'evento del canale come negli altri test multi-scheda) → il menu dice «Tutti», le offerte di Spesa visibili.
  - `'aggiungere un prodotto lo mette nel preset scelto'`: menu «in Spesa» → scrivere «caffè», Invio → PUT `/presets` con caffè in Spesa (e Discount invariato); scrivere di nuovo «caffè» → il messaggio «nome già usato» (`NAME_TAKEN`) e nessun PUT.
  - `'con un preset solo niente riferimenti né filtro'`: mock di partenza → nessun combobox «Preset», nessuna nota sotto i prodotti.
  - `'raggruppando per negozio la nota dice i preset dell\'insegna'`: «Raggruppa per» negozio → sotto Lidl «Discount».
  - Adattare i test esistenti che usano «Cosa cerco»/il menu «Preset»/«Crea il primo preset» nelle Offerte: senza preset le Offerte mostrano la spiegazione e il link «Crea il primo preset» a `/volantini/preset`; `'il menu del preset ha il tema di Volantini'` usa il menu «Preset» dei filtri con `TWO_PRESETS`.

- [ ] **Step 2: Run, expect FAIL**

Run: `cd apps/web && bun run build > /dev/null && bunx playwright test e2e/volantini -g "preset insieme|un preset solo"`
Expected: FAIL (nessuna nota, nessun filtro, «Cosa cerco» ancora lì).

- [ ] **Step 3: Implement**: in `OfferteTab` lo stato `preset: string | null` (`useState`, non salvato); `scoped = scopedPresets(presets, preset)`; righe `rowsOf(mergeResults(results, new Set(scoped.map(id))))`; nomi `searchedNames(scoped)`; `SearchStatus` conta i volantini delle insegne di `scoped`; sezioni come oggi; `AddProduct` al posto di `SearchSetup` (aggiunge con `updatePreset` al preset del menu, di partenza quello del filtro o il primo in ordine; con nessun preset non c'è). In `OffersTable.paneItem` la nota con ≥2 preset: per ricerca `presetsText(presetsOfProduct(presets, title))`, per negozio `presetsText(presetsOfShop(presets, retailerSlug))`, per categoria nessuna. La barra dei filtri si mostra anche quando il filtro per preset lascia zero righe (altrimenti non si torna a Tutti).

- [ ] **Step 4: Run, expect PASS** il comando dello Step 2, poi `bunx playwright test e2e/volantini` e `bunx vitest run src/features/volantini`.
Expected: tutto verde.

- [ ] **Step 5: Commit**

```bash
git add -A apps/web
git commit -m "feat(volantini): offerte di tutti i preset, con il preset di ogni prodotto e il filtro"
```

### Task 5: Volantini per preset, e documentazione

**Files:**
- Modify: `apps/web/src/features/volantini/volantini/FlyersTab.tsx`, `CLAUDE.md`
- Test: `apps/web/e2e/volantini.spec.ts`

**Interfaces:**
- Consumes: Task 1 (`scopedPresets`, `presetsOfShop`, `presetsText`), Task 4 (`PaneItem.note`).

- [ ] **Step 1: Write the failing tests** (e2e, nel `describe` della scheda Volantini, con `TWO_PRESETS` e volantini di Conad e Lidl):
  - `'sotto ogni insegna i suoi preset'`: pulsante Conad con la nota «Spesa», Lidl «Discount».
  - `'il filtro per preset restringe insegne, numeri e Leggi i nuovi'`: Preset → Spesa: nell'elenco solo Conad; il numero di «Tutti» e «Leggi i N nuovi» contano solo i volantini di Conad.
  - `'con un preset solo la scheda non ha il filtro per preset'`.

- [ ] **Step 2: Run, expect FAIL**

Run: `cd apps/web && bun run build > /dev/null && bunx playwright test e2e/volantini -g "suoi preset|filtro per preset restringe insegne|non ha il filtro per preset"`
Expected: FAIL.

- [ ] **Step 3: Implement**: in `FlyersTab` lo stato `preset` come nelle Offerte; i volantini filtrati alle insegne di `scopedPresets` **prima** di numeri, gruppi e `toDownload`; il menu «Preset» (stesso componente o stessa forma di quello delle Offerte) accanto ai filtri per stato, solo con ≥2; `shopItem` con la nota. In `CLAUDE.md`: la pagina Preset, la ricerca per preset (una richiesta ciascuno, unione, nome come identità), niente preset attivo, riferimento e filtro con ≥2 preset nelle Offerte e nei Volantini, l'avviso; togliere «I preset ora si scelgono… nella scheda Offerte» e «Cosa cerco».

- [ ] **Step 4: Run, expect PASS** il comando dello Step 2, poi `bunx playwright test e2e/volantini`, `bunx vitest run src/features/volantini`, `bunx tsc --noEmit`, `bunx biome check apps/web`.
Expected: tutto verde e pulito.

- [ ] **Step 5: Commit**

```bash
git add -A apps/web CLAUDE.md
git commit -m "feat(volantini): la scheda Volantini con i preset di ogni insegna e il filtro"
```
