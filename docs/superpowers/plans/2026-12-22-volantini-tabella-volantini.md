# Scheda Volantini in tabella — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Le copertine grandi della scheda Volantini diventano una tabella con miniature sul computer e righe compatte sul telefono.

**Architecture:** Stato e ordinamento come funzioni pure in `lib/flyers.ts` (testate con Vitest). `FlyersTab.tsx` tiene filtri, coda e ricerca automatica; l'elenco passa a `volantini/FlyersTable.tsx`, che con `useWide` mostra la Table di shadcn (computer) o un elenco di righe compatte (telefono), una sola delle due nel DOM. `SortHeader`/`ariaSort` escono da `categorie/ProductsTable.tsx` in `components/SortHeader.tsx`.

**Tech Stack:** React 19, Table di shadcn (`@rc/ui/components/table`), Tailwind 4, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-22-volantini-tabella-volantini-design.md`

## Global Constraints

- Nomi accessibili invariati: link "Apri il volantino <nome>", pulsanti "<Azione> <nome>" (Leggi / Annulla / Riprova / Leggi comunque), barra "Pagine lette di <negozio>"; la miniatura è un link `tabIndex={-1}` `aria-hidden` (un solo link per volantino per la tastiera).
- Etichette di stato: "Pagina N di M", "In coda", "Scaduto", "Non è spesa", "Letto", "Lettura non riuscita", "Annullato", "Da leggere"; giallo i saltati, rosso la coda.
- Miniatura circa 36×48 px sul computer (`w-9`, 3/4), 40 px di larghezza sul telefono; scaduti e saltati grigi e sbiaditi.
- Ordinamento di partenza: Negozio crescente, poi titolo. "Fino al": senza data sempre in fondo. Niente ordinamento sul telefono, niente localStorage.
- Testi in italiano; sotto `md` (768 px) le righe, sopra la tabella (`useWide`).

## Review Focus

- Volantino senza titolo: al posto del titolo il nome del negozio, come oggi.
- Volantino senza `expiresOn`: "—" nella colonna, in fondo anche ordinando al contrario.
- Titoli lunghi a 360 px: vanno a capo, la riga non esce dallo schermo di lato.
- Volantino in lettura che finisce mentre la tabella è aperta: lo stato passa a "Letto" e la barra sparisce (test esistente "segue la lettura fino alla fine").
- Scaduti: "Scaduto" nello stato e nessuna azione oltre "Apri".

---

### Task 1: Stato e ordinamento dei volantini

**Files:**
- Modify: `apps/web/src/features/volantini/lib/flyers.ts`
- Test: `apps/web/src/features/volantini/lib/flyers.test.ts`

**Interfaces:**
- Produces: `isSkipped(f: SavedFlyer): boolean`; `flyerStatus(f: SavedFlyer): string` (stesse regole di `coverLabel` di `FlyersTab.tsx`, ma i letti danno `'Letto'` invece di `null`); `type FlyerSort = { key: 'negozio' | 'scadenza'; desc: boolean }`; `sortFlyers(list: readonly SavedFlyer[], sort: FlyerSort): SavedFlyer[]` (nuovo array).

- [ ] **Step 1: test che falliscono**, in `flyers.test.ts`:
  - `flyerStatus`: `{status:'downloading', pagesRead:3, pagesTotal:12}` → `'Pagina 3 di 12'`; `pagesTotal:null` → `'Pagina 3 di ?'`; `queued` → `'In coda'`; `{expired:true, status:'downloaded'}` → `'Scaduto'`; `{status:'downloaded', skippedFromPage:2}` → `'Non è spesa'`; `downloaded` → `'Letto'`; `error` → `'Lettura non riuscita'`; `{status:'idle', cancelled:true}` → `'Annullato'`; `idle` → `'Da leggere'`.
  - `sortFlyers` per negozio: Lidl·B, Conad·Z, Conad·A → Conad·A, Conad·Z, Lidl·B; `desc:true` → Lidl·B, Conad·Z, Conad·A.
  - `sortFlyers` per scadenza: 2026-12-27, null, 2026-12-24 → 24, 27, null; con `desc:true` → 27, 24, null; a parità di data, per negozio.
- [ ] **Step 2:** `cd apps/web && bunx vitest run src/features/volantini/lib/flyers.test.ts` → FAIL (funzioni non esportate).
- [ ] **Step 3:** implementare in `lib/flyers.ts` (confronto con `localeCompare(…, 'it')`; titolo null come stringa vuota).
- [ ] **Step 4:** stesso comando → PASS.
- [ ] **Step 5:** commit `feat(volantini): stato e ordinamento dei volantini come funzioni pure`.

### Task 2: La tabella e le righe compatte

**Files:**
- Create: `apps/web/src/features/volantini/volantini/FlyersTable.tsx`, `apps/web/src/features/volantini/components/SortHeader.tsx`
- Modify: `apps/web/src/features/volantini/volantini/FlyersTab.tsx` (via griglia, `FlyerCard`, `coverLabel`, `skipped`, `labelColor`, `Progress`, `ACTION_LABEL` passano in `FlyersTable.tsx`), `apps/web/src/features/volantini/categorie/ProductsTable.tsx` (importa `SortHeader`, `ariaSort`), `apps/web/e2e/volantini.spec.ts`, `CLAUDE.md` (riga Web della sotto-app Volantini: la scheda Volantini è una tabella con miniature, righe compatte sul telefono)

**Interfaces:**
- Consumes: Task 1 (`flyerStatus`, `isSkipped`, `sortFlyers`, `FlyerSort`).
- Produces: `FlyersTable({ flyers, actions }: { flyers: readonly SavedFlyer[]; actions: FlyersState })` — riceve i volantini già filtrati; ordina lui. `SortHeader` e `ariaSort` con la stessa firma di oggi.

- [ ] **Step 1: test e2e che falliscono.** Helper `flyerCard` → `flyerRow(page, name)` = `page.getByRole('tabpanel').getByRole('table', { name: 'Volantini' }).getByRole('row').filter({ hasText: name })`; aggiornare i test esistenti che usano `flyerCard` o `getByRole('listitem').filter({ hasText: 'Aldi' })`. Nuovi test:
  - `'i volantini stanno in una tabella con miniature piccole'`: intestazioni Negozio, Volantino, Fino al, Stato; riga Lidl contiene "Letto"; la larghezza dell'`img` della riga ≤ 48.
  - `'ordina i volantini per scadenza'`: clic su "Fino al" → ordine delle righe per `expiresOn` (dati del mock), `aria-sort="ascending"`; secondo clic → `descending`.
  - `'sul telefono i volantini sono righe compatte'`: viewport 390×844, nessuna `table`, elenco `getByRole('list', { name: 'Volantini' })` con un `listitem` per volantino, altezza di ognuno < 90, nessuno scorrimento orizzontale della pagina; "Annulla Coop" e "Apri il volantino Coop…" visibili nella riga di Coop.
- [ ] **Step 2:** `cd apps/web && bun run build && bunx playwright test e2e/volantini -g "tabella con miniature|per scadenza|righe compatte"` → FAIL.
- [ ] **Step 3:** `SortHeader.tsx`, poi `FlyersTable.tsx` e `FlyersTab.tsx` come da spec e Global Constraints. Sul computer: `Table aria-label="Volantini"`, intestazioni miniatura e azioni `sr-only` ("Copertina", "Azioni"), Negozio e Fino al con `SortHeader` e `aria-sort`; "—" senza data. Sul telefono: `ul aria-label="Volantini"` con `divide-y`.
- [ ] **Step 4:** `bunx playwright test e2e/volantini` → PASS tutto; `bunx tsc --noEmit` e `bunx biome check --write` puliti.
- [ ] **Step 5:** screenshot dei dati veri (computer 1280×800 e telefono 390×844, chiaro e scuro) e confronto con lo spec.
- [ ] **Step 6:** commit `feat(volantini): la scheda Volantini in tabella, righe compatte sul telefono`.
