# Scheda Volantini per insegna — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** La scheda Volantini in due riquadri come le Offerte: a sinistra le insegne col numero di volantini, a destra i volantini di quella scelta.

**Architecture:** Si estraggono da `offerte/OffersTable.tsx` l'elenco dei gruppi, la disposizione in due riquadri (uno alla volta sotto `lg`) e la testata del riquadro destro in `components/GroupPanes.tsx`, usati dalle Offerte (senza cambiare comportamento) e dalla scheda Volantini. Le insegne si ricavano con una funzione pura (`shopGroups` in `lib/flyers.ts`); l'insegna scelta va nell'indirizzo con lo stesso `?gruppo=` delle Offerte.

**Tech Stack:** React 19, TanStack Router 1.171, Tailwind v4, shadcn (Base UI), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-23-volantini-volantini-per-insegna-design.md`

## Global Constraints

- Testi in italiano; etichette: elenco "Negozi", ritorno visibile "Negozi" con nome "Torna ai negozi", conteggio "1 volantino" / "N volantini".
- Due riquadri da `lg` (`useWide('lg')`), uno alla volta sotto, come le Offerte.
- Chiave dell'insegna: `retailerSlug`, o `retailerName` se lo slug è `null`. Conad, Conad City, Conad Superstore restano separate.
- I numeri dei filtri per stato e "Leggi i N nuovi" contano tutte le insegne.
- Niente insegna "Tutte" a sinistra.
- Le Offerte non cambiano comportamento: la loro suite e2e resta verde senza modifiche ai test (tranne import).
- e2e: `cd apps/web && bun run build && bunx playwright test e2e/volantini` (il build serve dopo ogni modifica al codice).

## Review Focus

- Sul telefono, dentro un'insegna, un filtro per stato che la toglie: si torna all'elenco, senza pagina vuota (test in Task 3).
- La coda che avanza mentre si guarda un'insegna (l'elenco si rilegge ogni pochi secondi): l'insegna scelta resta, la riga si aggiorna (test in Task 3).
- Un'insegna senza slug: chiave = nome, l'indirizzo con spazi funziona (unit test in Task 2).
- Tornare alle Offerte da `?scheda=volantini&gruppo=lidl` (e viceversa): il gruppo non passa da una scheda all'altra (test in Task 3).
- Le Offerte dopo l'estrazione: stesso fuoco, stesso ritorno, stessa scelta della prima (suite e2e esistente, Task 1).

---

### Task 1: Componenti comuni dei due riquadri, usati dalle Offerte

**Files:**
- Create: `apps/web/src/features/volantini/components/GroupPanes.tsx`
- Modify: `apps/web/src/features/volantini/offerte/OffersTable.tsx` (GroupList, testata di Group, OffersTable)
- Modify: `apps/web/src/features/volantini/lib/offerTable.ts` (`chosenSection` generico)
- Modify: `apps/web/src/routes/volantini/index.tsx` (import di `GroupNavigation`)

**Interfaces:**
- Produces, in `components/GroupPanes.tsx`:
  - `export type GroupNavigation = 'push' | 'replace'` (spostato da OffersTable).
  - `export interface PaneItem { key: string; title: string; mark?: ReactNode; count: number; /** dopo il numero, sr-only: " offerte" */ unit: string; /** segni dopo il numero (errore, lettura) */ after?: ReactNode }`
  - `export interface DetailPane { onBack: (() => void) | null; focusTitle?: RefObject<boolean> }`
  - `export function GroupPanes(props: { items: readonly PaneItem[]; label: string; group: string | undefined; onGroup: (key: string, how: GroupNavigation) => void; onBack: () => void; detail: (key: string, pane: DetailPane) => ReactNode }): ReactNode` — da `lg` griglia `[15rem_minmax(0,1fr)]` con l'elenco fermo a sinistra e `detail(scelto, { onBack: null })`, scelto = `chosenSection(items, group)`; sotto `lg` l'elemento dell'indirizzo → `detail(key, { onBack, focusTitle })`, altrimenti l'elenco con la freccia e il ritorno del fuoco. È la logica di oggi di `OffersTable`, invariata.
  - `export function PaneHeader(props: { id: string; title: string; mark?: ReactNode; count: string; label: string; backLabel: string; onBack: (() => void) | null; focusTitle?: RefObject<boolean>; tools?: ReactNode }): ReactNode` — barra di ritorno (con `tools` a destra) se `onBack`, poi l'h3 (`id`, DISPLAY, `tabIndex -1`, fuoco quando `focusTitle.current`) con `mark`, titolo e `count` a destra. Il `<section aria-labelledby={id}>` resta a chi lo usa.
- Produces, in `lib/offerTable.ts`: `chosenSection<T extends { key: string }>(list: readonly T[], key: string | undefined): T | undefined`.

- [ ] **Step 1: Prima dell'estrazione, verificare che la suite delle Offerte sia verde**

Run: `cd apps/web && bun run build && bunx playwright test e2e/volantini -g "gruppo|telefono|offert|Raggruppa|quantità" --reporter=line`
Expected: tutti passano (è la rete di sicurezza: un refactor non ha un test rosso nuovo).

- [ ] **Step 2: Creare `GroupPanes.tsx` spostandoci `GroupList` (generico su `PaneItem`, `nav aria-label={label}`, numero a 0 spento se non scelto, `first-letter:uppercase`), la testata e la disposizione; `OffersTable` mappa le sezioni in `PaneItem` (`mark` = `GroupMark`, `unit` = " offerta"/" offerte") e rende `Group` dentro `detail`, passando `tools={!table && <SortMenu …/>}` alla testata.**

- [ ] **Step 3: Rendere generico `chosenSection` e aggiornare l'import della route.**

- [ ] **Step 4: Tutta la suite Volantini e i test unitari**

Run: `cd apps/web && bunx tsc --noEmit && bun run build && bunx playwright test e2e/volantini --reporter=line && bunx vitest run src/features/volantini`
Expected: tutto verde, nessun test e2e cambiato.

- [ ] **Step 5: Commit**

```bash
git add apps/web/src
git commit -m "refactor(volantini): due riquadri in componenti comuni"
```

---

### Task 2: Le insegne dei volantini (`shopGroups`)

**Files:**
- Modify: `apps/web/src/features/volantini/lib/flyers.ts`
- Test: `apps/web/src/features/volantini/lib/flyers.test.ts`

**Interfaces:**
- Produces: 
  ```ts
  export interface ShopGroup {
    key: string;               // retailerSlug ?? retailerName
    name: string;              // retailerName
    retailerSlug: string | null;
    flyers: SavedFlyer[];      // nell'ordine ricevuto
    failed: boolean;           // un volantino non scaduto con status 'error'
    busy: boolean;             // un volantino 'queued' o 'downloading'
  }
  export function shopGroups(flyers: readonly SavedFlyer[]): ShopGroup[]; // per nome (localeCompare 'it'), poi chiave
  ```

- [ ] **Step 1: Test che falliscono, in `describe('shopGroups')`**

```ts
test('un gruppo per insegna, per nome, coi suoi volantini', () => {
  const g = shopGroups([flyer({ id: 'a', retailerSlug: 'conad-city', retailerName: 'Conad City' }),
    flyer({ id: 'b', retailerSlug: 'conad', retailerName: 'Conad' }),
    flyer({ id: 'c', retailerSlug: 'conad', retailerName: 'Conad' })]);
  expect(g.map((x) => [x.key, x.name, x.flyers.map((f) => f.id)])).toEqual([
    ['conad', 'Conad', ['b', 'c']], ['conad-city', 'Conad City', ['a']]]);
});
test('senza slug la chiave è il nome', () => {
  expect(shopGroups([flyer({ id: 'a', retailerSlug: null, retailerName: 'Il Gigante' })])[0]?.key).toBe('Il Gigante');
});
test('failed: un errore non scaduto; busy: in coda o in lettura', () => {
  const [a, b, c] = shopGroups([
    flyer({ id: '1', retailerSlug: 'a', retailerName: 'A', status: 'error' }),
    flyer({ id: '2', retailerSlug: 'b', retailerName: 'B', status: 'error', expired: true }),
    flyer({ id: '3', retailerSlug: 'c', retailerName: 'C', status: 'queued' })]);
  expect([a?.failed, a?.busy, b?.failed, c?.failed, c?.busy]).toEqual([true, false, false, false, true]);
});
test('nessun volantino, nessun gruppo', () => expect(shopGroups([])).toEqual([]));
```
(`flyer` = il costruttore di `SavedFlyer` già usato nel file di test, o uno nuovo con gli stessi campi di `savedFlyer` del mock e2e.)

- [ ] **Step 2: Run** `cd apps/web && bunx vitest run src/features/volantini/lib/flyers.test.ts` — Expected: FAIL, `shopGroups` non esiste.
- [ ] **Step 3: Implementare `shopGroups`.**
- [ ] **Step 4: Run** lo stesso comando — Expected: PASS.
- [ ] **Step 5: Commit** `feat(volantini): le insegne dei volantini, con errori e coda`

---

### Task 3: La scheda Volantini in due riquadri

**Files:**
- Modify: `apps/web/src/features/volantini/volantini/FlyersTab.tsx` (via `ShopFilter` e lo stato del negozio; `GroupPanes`)
- Modify: `apps/web/src/features/volantini/volantini/FlyersTable.tsx` (senza colonna/riga Negozio; `ShopFlyers`)
- Modify: `apps/web/src/routes/volantini/index.tsx` (`showGroup` tiene `scheda`; `FlyersTab` riceve `group`, `onGroup`, `onBack`)
- Modify: `apps/web/e2e/volantini.spec.ts`
- Modify: `CLAUDE.md` (paragrafo Web della sotto-app Volantini: la scheda Volantini)

**Interfaces:**
- Consumes: `GroupPanes`, `PaneHeader`, `PaneItem`, `DetailPane`, `GroupNavigation` (Task 1); `shopGroups`, `ShopGroup` (Task 2).
- Produces: `FlyersTab({ group, onGroup, onBack }: { group: string | undefined; onGroup: (key: string, how: GroupNavigation) => void; onBack: () => void })`.
- Decisioni:
  - Elenco: `shopGroups(filtrati per stato)` → `PaneItem` con `mark` = `RetailerLogo` (dal catalogo per slug) , `unit` = " volantino"/" volantini", `after` = pallino `bg-destructive` se `failed` (sr-only ", con un errore") e `LoaderCircle` `motion-safe:animate-spin` se `busy` (sr-only ", in lettura").
  - Destra: `<section>` con `PaneHeader` (titolo = nome, `mark` = logo, `count` = "N volantini", label "Negozi", backLabel "Torna ai negozi") e la tabella dei suoi volantini.
  - Tabella: colonne Volantino, Fino al (unica ordinabile, partenza crescente), Prodotti, Stato, azioni; righe compatte con sotto il titolo `fino al 24/12 · 292 prodotti` (le parti che ci sono, unite da " · ").
  - `showGroup` della route: `search: { ...(tab !== 'offerte' && { scheda: tab }), ...(key !== null && { gruppo: key }) }`.

- [ ] **Step 1: Test e2e che falliscono (nuovi)**

Helper: `const openShop = (page: Page, shop: string) => page.getByRole('navigation', { name: 'Negozi' }).getByRole('button', { name: new RegExp(`^${shop}\\s*\\d`) }).click();`

- `'i volantini per insegna: a sinistra col numero, a destra quelli della scelta'`: mock con `FLYERS` più `{ ...LIDL, id: 'lidl-2', title: 'Natale' }`; i pulsanti di "Negozi" sono Conad, Coop, Eurospin, Lidl, MD in quest'ordine; quello di Lidl ha nome `/^Lidl\s*2 volantini/`; Conad ha `aria-current`; `openShop(page,'Lidl')` → l'URL contiene `scheda=volantini` e `gruppo=lidl`, la regione "Lidl" ha 2 righe nella tabella "Volantini"; nessun `combobox` "Negozio", nessun `columnheader` "Negozio".
- `'il filtro per stato vale per l'elenco delle insegne, i numeri dei filtri per tutte'`: "Da leggere" → Lidl non è nell'elenco; "Tutti" mostra 5 e resta 5 dopo `openShop(page,'MD')`.
- `'un'insegna con un errore o in lettura lo dice'`: pulsante MD `/errore/`, Coop `/in lettura/`, Lidl né l'uno né l'altro.
- `'ricaricando si ritrova l'insegna; una che non c'è più lascia la prima'`: `goto('/volantini?scheda=volantini&gruppo=lidl')` → Lidl `aria-current`; `gruppo=nessuno` → Conad `aria-current`.
- `'il gruppo non passa da una scheda all'altra'`: da `?scheda=volantini&gruppo=lidl` clic sulla scheda Offerte → l'URL non ha `gruppo`.
- `'sul telefono prima le insegne, poi i volantini; indietro torna alle insegne'` (390×844): elenco con le frecce; tocco su Lidl → regione Lidl, elenco sparito, titolo col fuoco; "Torna ai negozi" → elenco, fuoco sul pulsante Lidl; di nuovo Lidl e `page.goBack()` → elenco.
- `'sul telefono, un filtro che toglie l'insegna aperta riporta all'elenco'`: aperta MD, "Letti" → c'è la `navigation` "Negozi", nessuna regione MD.
- `'la coda che avanza non cambia l'insegna scelta'`: sequenza di risposte del mock per Coop (pagine 1 → 3 di 3, come il test esistente con `base`); scelta Coop su computer, poi la riga di Coop arriva a "Letto"/3 prodotti o simile, e Coop resta `aria-current`.
- `'sul telefono la riga dice scadenza e prodotti, senza il negozio'`: Lidl letto con `expiresOn` → testo `fino al 27/12 · 42 prodotti`.

Riscrivere `'Leggi i nuovi segue il negozio scelto'` come `'Leggi i nuovi conta tutte le insegne'`: con Lidl aperta "Leggi il nuovo" c'è, e manda `{ ids: [EUROSPIN.id] }`. Togliere `'filtra i volantini per negozio'` (il menu non c'è più; l'elenco lo sostituisce, coperto dal primo test).

- [ ] **Step 2: Run** `cd apps/web && bun run build && bunx playwright test e2e/volantini -g "per insegna|insegne|insegna|tutte le insegne|scheda all'altra|senza il negozio|coda che avanza" --reporter=line` — Expected: FAIL (non c'è l'elenco "Negozi").
- [ ] **Step 3: Implementare** (file sopra), poi adattare i test esistenti della scheda: dove si cercano righe di un'insegna diversa dalla prima, prima `openShop`; i test d'ordine (per negozio / scadenza / scaduti in fondo) diventano dentro un'insegna con più volantini, ordinati per "Fino al". Aggiornare CLAUDE.md (scheda Volantini: due riquadri, `?gruppo=` anche lì, niente menu negozi, colonna Negozio tolta, i numeri dei filtri e "Leggi i nuovi" su tutte).
- [ ] **Step 4: Run** `cd apps/web && bunx tsc --noEmit && bun run build && bunx playwright test e2e/volantini --reporter=line && bunx vitest run src/features/volantini` — Expected: tutto verde.
- [ ] **Step 5: Commit** `feat(volantini): scheda Volantini per insegna, in due riquadri`
