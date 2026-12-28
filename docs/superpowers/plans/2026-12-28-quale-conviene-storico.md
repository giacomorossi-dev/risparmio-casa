# «Quale conviene?» in Utilità e storico delle utilità — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The «Confronta prezzi» utility becomes «Quale conviene?» (per-use units, unit that follows, unit typed in the quantity, clear verdict on top), the old Quale conviene app goes away with a redirect, and every utility keeps a self-filling history.

**Architecture:** Pure price logic in `lib/calc/shopping.ts`, pure copy/row helpers in `features/utilita/components/qualeConviene.ts`. History: pure rule/entries/time helpers in `features/utilita/history/`, a localStorage store like `usePinned`, a `ToolSession` provider (keyed by the existing «Ricomincia» run counter) that every tool feeds through `useToolState` (replaces `useState`) and through the kit fields, and a `ToolHistory` list rendered *outside* the remounted body in the page and in the floating window.

**Tech Stack:** React 19, TanStack Router/Start, Vitest (logic only, no testing-library), Playwright e2e against the production build, Biome.

**Spec:** `docs/superpowers/specs/2026-12-28-quale-conviene-storico-design.md`

## Global Constraints

- Branch `feat/quale-conviene-utilita` (spec committed, 171d4c0). Commits end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Slug stays `confronta-prezzi`; name «Quale conviene?».
- Units: g, kg, ml, cl, l, pezzi, lavaggi, capsule, rotoli, strappi; each use is its own type. Per texts: «al kg», «al litro», «al pezzo», «al lavaggio», «alla capsula», «al rotolo», «allo strappo».
- Small unit prices: > 0 and < 0,01 € → 4 decimals; > 0 and < 0,10 € → 3; otherwise 2.
- History: localStorage `utilita:storico`; write after `SETTLE_MS = 1000` without changes, only with a result and values ≠ session baseline; an entry freezes after `FREEZE_MS = 10_000` without changes; new entry also after «Ricomincia», restoring, values back to baseline, reload. At most `MAX_ENTRIES = 20` per utility; `SHOWN_ENTRIES = 5` visible, the rest with «Mostra tutti gli N …» / «Mostra meno». Calculator: one entry per Enter (manual).
- Copy (exact): section titles «Calcoli fatti» / «Confronti fatti» (confronta-prezzi) / «Conti fatti» (calcolatrice); nouns «calcoli» / «confronti» / «conti»; empty text «Ancora nessuno: i calcoli che fai restano qui.»; times «oggi 15:42», «ieri 9:10», «3 dic», other year «3 dic 2025».
- UI rules (CLAUDE.md): spacing in whole 4 px steps (`gap-2` label/field, `gap-1` stacked lines); parts don't appear/disappear by data (the history section is always there); disabled-but-focusable = `focusableWhenDisabled` + `aria-disabled:opacity-50`; import `@rc/ui/components/<x>` wrappers only.
- `Intl` euro formatting puts a no-break space before «€»: Vitest expectations write `\u00a0€`, e2e use `/\s*€/` or `toContainText` with the plain text where Playwright normalises.
- Never touch the real dev DB; this plan is frontend-only.

## Review Focus

1. A broken or old `utilita:storico` value, or a restored entry whose values don't fit the current tool (missing key, wrong type, rows of the wrong shape) → the tool starts from its defaults, nothing crashes. Tests: `parseHistory` (Task 4), `rowsFrom` (Task 2), e2e «storico rovinato» (Task 5).
2. Leaving within 1 s of the last keystroke («Ricomincia», closing the tool, changing page) → the last result is still saved. Test: e2e «si salva anche uscendo subito» (Task 5).
3. The same utility open in the page and in the floating window → two separate entries, neither overwrites the other. Test: e2e «pagina e finestra scrivono voci diverse» (Task 5).
4. Quantities typed in many shapes («1,5 L», «500ml», «6 x 1,5 l», «4x125g», «1.500 g», «1 rotolo») → right number and unit. Test: `readQuantity` cases (Task 1).
5. Unit following edge cases: a unit chosen or typed by hand is never overwritten by the first product; removing the first product keeps the others' units. Test: `chooseUnit`/`typeQuantity` cases (Task 2).

---

### Task 1: Price logic for per-use units, typed units, ties, small prices

**Files:**
- Modify: `apps/web/src/lib/calc/shopping.ts`
- Modify: `apps/web/src/lib/calc/shopping.test.ts`
- Modify (compile only): `apps/web/src/features/utilita/components/Shopping.tsx`

**Interfaces:**
- Produces:
  - `type PriceUnit = 'g' | 'kg' | 'ml' | 'cl' | 'l' | 'pz' | 'lavaggi' | 'capsule' | 'rotoli' | 'strappi'`
  - `type PricePer = 'kg' | 'l' | 'pz' | 'lavaggio' | 'capsula' | 'rotolo' | 'strappo'`
  - `interface PriceComparison { rows: (ComparedRow | null)[]; winners: number[]; allEqual: boolean; mixed: boolean }` (replaces `best`; `winners` = indices at the lowest price, compared at 1e-6 €, only when not mixed and ≥ 2 rows compare; `allEqual` = every compared row is a winner and ≥ 2 compare; winners have `extraPct` 0)
  - `readQuantity(input: string): { quantity: number; unit: PriceUnit | null; text: string }` — strips one trailing unit word (case-insensitive, optional space, must follow a digit, space, `.` or `,` or be the whole input), `text` = the rest trimmed, `quantity = parseQuantity(text)` (NaN if incomplete). Aliases: g/gr/grammi→g; kg/chilo/chili/kilo→kg; ml; cl; l/lt/litro/litri→l; pz/pezzo/pezzi→pz; lavaggio/lavaggi; capsula/capsule; rotolo/rotoli; strappo/strappi.
  - `unitPriceDecimals(value: number): 2 | 3 | 4`

- [ ] **Step 1: Write the failing tests** in `shopping.test.ts` (replace uses of `best` with `winners`):

```ts
describe('readQuantity', () => {
  it.each([
    ['500 ml', 500, 'ml', '500'],
    ['1,5l', 1.5, 'l', '1,5'],
    ['1,5 L', 1.5, 'l', '1,5'],
    ['4x125 g', 500, 'g', '4x125'],
    ['4x125g', 500, 'g', '4x125'],
    ['6 x 1,5 l', 9, 'l', '6 x 1,5'],
    ['1.500 g', 1500, 'g', '1.500'],
    ['1 kg', 1, 'kg', '1'],
    ['30 lavaggi', 30, 'lavaggi', '30'],
    ['1 rotolo', 1, 'rotoli', '1'],
    ['2 litri', 2, 'l', '2'],
    ['500', 500, null, '500'],
  ])('%s', (input, quantity, unit, text) => {
    expect(readQuantity(input)).toEqual({ quantity, unit, text });
  });
  it('solo l’unità: quantità incompleta', () => {
    const r = readQuantity('ml');
    expect(r.unit).toBe('ml');
    expect(r.quantity).toBeNaN();
  });
});

describe('unitPriceDecimals', () => {
  it.each([[1.29, 2], [0.1, 2], [0.05, 3], [0.01, 3], [0.0045, 4], [0, 2]])('%s → %s', (v, d) =>
    expect(unitPriceDecimals(v)).toBe(d));
});

describe('comparePrices per uso e pari prezzo', () => {
  it('al lavaggio', () => {
    const cmp = comparePrices([{ price: 9.99, quantity: 44, unit: 'lavaggi' }, { price: 6, quantity: 24, unit: 'lavaggi' }]);
    expect(cmp.rows[0]).toMatchObject({ per: 'lavaggio' });
    expect(cmp.winners).toEqual([0]);
  });
  it('lavaggi e capsule non si confrontano', () => {
    const cmp = comparePrices([{ price: 9.99, quantity: 44, unit: 'lavaggi' }, { price: 3, quantity: 10, unit: 'capsule' }]);
    expect(cmp.mixed).toBe(true);
    expect(cmp.winners).toEqual([]);
  });
  it('a pari prezzo vincono tutti i pari', () => {
    const cmp = comparePrices([
      { price: 1.29, quantity: 1, unit: 'l' }, { price: 1.5, quantity: 1, unit: 'l' }, { price: 1.29, quantity: 1000, unit: 'ml' },
    ]);
    expect(cmp.winners).toEqual([0, 2]);
    expect(cmp.allEqual).toBe(false);
    expect(cmp.rows[2]?.extraPct).toBe(0);
  });
  it('tutti uguali', () => {
    const cmp = comparePrices([{ price: 1.29, quantity: 1, unit: 'l' }, { price: 1.29, quantity: 1, unit: 'l' }]);
    expect(cmp).toMatchObject({ winners: [0, 1], allEqual: true });
  });
  it('un prodotto solo: nessun vincitore', () => {
    expect(comparePrices([{ price: 1, quantity: 1, unit: 'l' }, null])).toMatchObject({ winners: [], allEqual: false });
  });
});
```

- [ ] **Step 2: Run and watch it fail**

Run: `cd apps/web && bunx vitest run src/lib/calc/shopping.test.ts`
Expected: FAIL (`readQuantity`/`unitPriceDecimals` not exported, `winners` undefined).

- [ ] **Step 3: Implement** the types, `UNITS` entries (`lavaggi→lavaggio`, `capsule→capsula`, `rotoli→rotolo`, `strappi→strappo`, size 1), `winners`/`allEqual`, `readQuantity`, `unitPriceDecimals` in `shopping.ts`. In `Shopping.tsx` only make it compile: `PER_TEXT`/`PER_NAME` get the new keys, `UNIT_OPTIONS` unchanged, `cmp.best` → `cmp.winners[0] ?? null` (Task 3 rewrites this file).

- [ ] **Step 4: Run tests and typecheck**

Run: `cd apps/web && bunx vitest run src/lib/calc && bunx tsc --noEmit`
Expected: PASS, no type errors.

- [ ] **Step 5: Commit** `feat(utilita): prezzi per uso, unità scritta nella quantità, pari prezzo`

### Task 2: «Quale conviene?» copy and row helpers

**Files:**
- Create: `apps/web/src/features/utilita/components/qualeConviene.ts`
- Test: `apps/web/src/features/utilita/components/qualeConviene.test.ts`

**Interfaces:**
- Consumes: Task 1 (`PriceUnit`, `PricePer`, `PriceRow`, `PriceComparison`, `comparePrices`, `readQuantity`, `unitPriceDecimals`), `parseNumber` from `lib/calc/parse.ts`.
- Produces:
  - `interface PriceRowInput { id: number; price: string; quantity: string; unit: PriceUnit; unitByHand: boolean }`
  - `UNIT_OPTIONS: { value: PriceUnit; label: string; one: string }[]` — g, kg, ml, cl, l (one = label), pezzi/pezzo, lavaggi/lavaggio, capsule/capsula, rotoli/rotolo, strappi/strappo
  - `PER_TEXT: Record<PricePer, string>`, `PER_NAME: Record<PricePer, string>` (chili, litri, pezzi, lavaggi, capsule, rotoli, strappi)
  - `unitPriceText(value: number, per: PricePer): string` — «1,29 € al litro»
  - `emptyRow(id: number, unit: PriceUnit): PriceRowInput` (`unitByHand: false`)
  - `chooseUnit(rows: PriceRowInput[], id: number, unit: PriceUnit): PriceRowInput[]` — sets that row's unit by hand; when it is the first row, also every row with `unitByHand: false` (write-through, so `row.unit` is always the shown unit)
  - `typeQuantity(rows: PriceRowInput[], id: number, quantity: string): PriceRowInput[]` — sets the text; a unit read by `readQuantity` applies like `chooseUnit`
  - `priceRowOf(row: PriceRowInput): PriceRow | null`
  - `verdictText(cmp: PriceComparison): string | null` (null = nothing to say yet)
  - `entrySummary(rows: PriceRowInput[], cmp: PriceComparison): { result: string; detail: string } | null`
  - `rowsFrom(value: unknown): PriceRowInput[] | null` — 2 to 6 rows of the right shape and known units, else null

- [ ] **Step 1: Write the failing tests** (helper `rows(...)` builds `PriceRowInput`s; `€` below is `\u00a0€`):

```ts
it('verdetto con due prodotti', () => {
  // 1 l a 1,29 · 500 ml a 0,75
  expect(verdictText(cmpOf(r1, r2))).toBe('Conviene il 1°: 1,29 € al litro. Il 2° costa il 16,3% in più.');
});
it('verdetto con tre, vince il terzo', () => expect(verdictText(three)).toBe('Conviene il 3°: 1,00 € al litro.'));
it('pari prezzo', () => expect(verdictText(tie)).toBe('Convengono il 1° e il 3°: 1,29 € al litro.'));
it('tre alla pari su quattro', () => expect(verdictText(tie3)).toBe('Convengono il 1°, il 2° e il 4°: 1,29 € al litro.'));
it('tutti uguali', () => expect(verdictText(equal)).toBe('Costano uguale: 1,29 € al litro.'));
it('tipi diversi', () => expect(verdictText(litriLavaggi)).toBe('Non si confrontano litri e lavaggi: scegli unità dello stesso tipo.'));
it('un prodotto solo: niente verdetto', () => expect(verdictText(single)).toBeNull());
it('prezzi piccoli', () => expect(unitPriceText(0.0045, 'strappo')).toBe('0,0045 € allo strappo'));

it('l’unità segue il primo prodotto', () => {
  const next = chooseUnit([emptyRow(1, 'g'), emptyRow(2, 'g')], 1, 'l');
  expect(next.map((r) => r.unit)).toEqual(['l', 'l']);
  expect(next[1]?.unitByHand).toBe(false);
});
it('un’unità scelta a mano non si tocca', () => {
  let rs = chooseUnit([emptyRow(1, 'g'), emptyRow(2, 'g')], 2, 'ml');
  rs = chooseUnit(rs, 1, 'kg');
  expect(rs.map((r) => r.unit)).toEqual(['kg', 'ml']);
});
it('l’unità scritta nella quantità', () => {
  const rs = typeQuantity([emptyRow(1, 'g'), emptyRow(2, 'g')], 1, '500 ml');
  expect(rs.map((r) => [r.quantity, r.unit, r.unitByHand])).toEqual([['500 ml', 'ml', true], ['', 'ml', false]]);
});
it('tolto il primo, gli altri tengono la loro unità', () => {
  const rs = chooseUnit([emptyRow(1, 'g'), emptyRow(2, 'g')], 1, 'l').filter((r) => r.id !== 1);
  expect(rs[0]?.unit).toBe('l');
});

it('voce dello storico', () => {
  expect(entrySummary(rowsLatte, cmpLatte)).toEqual({
    result: 'Conviene il 1°: 1,29 € al litro', detail: '1 l a 1,29 € · 500 ml a 0,75 €',
  });
});
it('voce con un prodotto solo', () => {
  expect(entrySummary(rowsSingle, cmpSingle)).toEqual({ result: '1,29 € al litro', detail: '1 l a 1,29 €' });
});
it('voce con l’unità scritta e al singolare', () => {
  // «4x125 g» a 2 € e «1» rotolo a 0,50 €
  expect(entrySummary(...).detail).toContain('4x125 g a 2,00 €');
  expect(entrySummary(...).detail).toContain('1 rotolo a 0,50 €');
});
it('voce: niente con tipi diversi o senza prodotti', () => {
  expect(entrySummary(rowsMixed, cmpMixed)).toBeNull();
  expect(entrySummary([emptyRow(1, 'g'), emptyRow(2, 'g')], comparePrices([null, null]))).toBeNull();
});
it('rowsFrom scarta valori rovinati', () => {
  expect(rowsFrom('x')).toBeNull();
  expect(rowsFrom([{ id: 1 }])).toBeNull();
  expect(rowsFrom([row(1, 'l'), { ...row(2, 'l'), unit: 'secchi' }])).toBeNull();
  expect(rowsFrom([row(1, 'l'), row(2, 'ml')])).toHaveLength(2);
});
```

The entry `result` is the verdict's first sentence without the final period; with one product it is that product's `unitPriceText`. The `detail` uses `readQuantity(...).text`, then the unit label (`one` when the quantity is 1 and the unit is a count), then `a <price>`; incomplete rows are left out; joined by « · ». A mixed comparison or no complete row gives `null`.

- [ ] **Step 2: Run and watch it fail**

Run: `cd apps/web && bunx vitest run src/features/utilita/components/qualeConviene.test.ts`
Expected: FAIL (module not found).

- [ ] **Step 3: Implement** `qualeConviene.ts` with the signatures above (percent with `Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 })`, ordinals `${n}°`, list «il 1°, il 2° e il 4°»; the «costa il X% in più» sentence only when exactly 2 rows compare and the loser's `extraPct` is not null).

- [ ] **Step 4: Run tests**

Run: `cd apps/web && bunx vitest run src/features/utilita`
Expected: PASS.

- [ ] **Step 5: Commit** `feat(utilita): testi e righe di «Quale conviene?»`

### Task 3: «Quale conviene?» page and window UI

**Files:**
- Modify: `apps/web/src/features/utilita/components/Shopping.tsx` (`ConfrontaPrezzi`)
- Modify: `apps/web/src/features/utilita/components/kit.tsx` (`srOnlyLabel?: boolean` on `NumberField` and `SelectField`: label gets `sr-only`)
- Modify: `apps/web/src/features/utilita/catalog.tsx` (`confronta-prezzi`)
- Modify: `apps/web/src/features/utilita/about.ts` (`confronta-prezzi`)
- Modify: `apps/web/e2e/utilita.spec.ts`

**Interfaces:**
- Consumes: Task 2 (`PriceRowInput`, `UNIT_OPTIONS`, `emptyRow`, `chooseUnit`, `typeQuantity`, `priceRowOf`, `verdictText`, `unitPriceText`), Task 1 (`comparePrices`).

Layout (top to bottom, `ToolBody`): the verdict `Result` without label (`verdictText`, or muted «Scrivi prezzo e quantità di almeno due prodotti.»); a header row `aria-hidden` («Prezzo (€)», «Quantità», «Unità», text-xs muted) on the same grid as the rows; one row per product, `role="group"` `aria-label="Prodotto N"`, grid `grid-cols-[1.5rem_1fr_1fr_5.5rem_2.25rem] gap-2` with «N°», price (`NumberField srOnlyLabel label="Prezzo (€)"`), quantity (`srOnlyLabel label="Quantità" placeholder="4x125 g"`), unit (`SelectField srOnlyLabel label="Unità"`, options from `UNIT_OPTIONS`), × («Togli il prodotto N», as today); under it, from column 2, the row note (text-sm): `unitPriceText` in bold plus Badge «Il più conveniente» for winners unless `allEqual`, or «X% in più», or «—». No bordered box per product. «Aggiungi un prodotto» as today (new row = `emptyRow(id, rows[0].unit)`; at most 6, focus to its price). State stays `useState` in this task (Task 5 switches it).

Catalog: `name: 'Quale conviene?'`, `description: 'Quale formato conviene davvero: prezzo al kg, al litro, al pezzo o per uso (al lavaggio, alla capsula, al rotolo), anche a confezioni (4x125 g).'`, keywords add `'quale conviene'`, `'lavaggio'`, `'capsula'`, `'rotolo'`, `'strappo'`, `'detersivo'`; it stays first in Risparmio.

About (`ABOUT['confronta-prezzi']`, exact):
1. «Per capire quale formato conviene davvero: scrivi prezzo e quantità di ogni prodotto, anche con l’unità («500 ml», «4x125 g», «30 lavaggi»), e vedi il prezzo al kg, al litro, al pezzo o per uso.»
2. «Esempio: latte da 1 l a 1,29 € e da 500 ml a 0,75 €. Il primo costa 1,29 € al litro, il secondo 1,50 €, cioè il 16% in più.»
3. «I detersivi si confrontano al lavaggio, anche quelli in capsule: un concentrato da 750 ml per 44 lavaggi batte spesso un flacone da 1,5 l per 24. Il caffè in capsule si confronta alla capsula.»
4. «La carta igienica conviene confrontarla allo strappo: rotoli per strappi a rotolo, perché 12 rotoli possono essere 1.800 strappi o 3.000.»
5. «Il formato grande conviene quasi sempre, ma non sempre: guarda il prezzo per unità, non la confezione. Puoi confrontare fino a 6 prodotti, con unità dello stesso tipo.»

- [ ] **Step 1: Rewrite the e2e test** «Confronta prezzi: …» as «Quale conviene?: l’unità segue, si scrive nella quantità, il verdetto è in cima» in `e2e/utilita.spec.ts`:
  - page heading «Quale conviene?»;
  - product 1: price 1,29, quantity 1, unit «l» via menu → product 2's unit combobox shows «l» without touching it;
  - product 2: price 0,75, quantity «500 ml» → its unit combobox shows «ml»;
  - first status (`page.getByRole('status').first()`) has text «Conviene il 1°: 1,29 € al litro. Il 2° costa il 16,3% in più.»; product 1 contains «Il più conveniente», product 2 contains «1,50 € al litro» and «16,3% in più»;
  - add product 3: price 2, quantity «4x125 g» → «4,00 € al kg» and the verdict contains «Non si confrontano»; remove it;
  - per use: product 1 «9,99» / «44 lavaggi», product 2 «6» / «24 lavaggi» → verdict starts «Conviene il 1°» and contains «al lavaggio».
  Keep `chooseUnit` helper (it opens the combobox named «Unità» inside the group).

- [ ] **Step 2: Run and watch it fail**

Run: `cd apps/web && bun run build > /tmp/claude-1000/s/368742847743/scratchpad/build.log 2>&1; bunx playwright test e2e/utilita.spec.ts --reporter=line`
Expected: FAIL on the new test (heading «Confronta prezzi», unit not following).

- [ ] **Step 3: Implement** the UI, kit prop, catalog and about changes above.

- [ ] **Step 4: Run tests**

Run: `cd apps/web && bunx vitest run src/features/utilita && bunx tsc --noEmit && bun run build > /tmp/claude-1000/s/368742847743/scratchpad/build.log 2>&1 && bunx playwright test e2e/utilita.spec.ts e2e/utilita-pannello.spec.ts --reporter=line`
Expected: PASS (about test still finds «Esempio»).

- [ ] **Step 5: Look at it** with a temporary screenshot spec (`e2e/zz-shot.spec.ts`, deleted after) of `/utilita/confronta-prezzi` at 1280 px and the tool inside the floating window, light and dark; fix spacing that isn't 4 px multiples or doesn't fit 22 rem.

- [ ] **Step 6: Commit** `feat(utilita): «Quale conviene?», più immediata`

### Task 4: History core (entries, rule, time, store)

**Files:**
- Create: `apps/web/src/features/utilita/history/entries.ts`, `entries.test.ts`
- Create: `apps/web/src/features/utilita/history/rule.ts`, `rule.test.ts`
- Create: `apps/web/src/features/utilita/history/when.ts`, `when.test.ts`
- Create: `apps/web/src/features/utilita/history/store.ts`

**Interfaces:**
- Produces:
  - `interface HistoryEntry { id: string; at: number; values: Record<string, unknown>; result: string; detail: string }`
  - `MAX_ENTRIES = 20`, `SHOWN_ENTRIES = 5`
  - `parseHistory(raw: string | null): Record<string, HistoryEntry[]>` — drops what isn't an object of arrays of valid entries (each field of the right type, `values` a plain object)
  - `upsertEntry(list: HistoryEntry[], entry: HistoryEntry): HistoryEntry[]` — same id removed, entry first, cut to 20
  - `removeEntry(list: HistoryEntry[], id: string): HistoryEntry[]`
  - `SETTLE_MS = 1000`, `FREEZE_MS = 10_000`
  - `interface SessionState { baseline: string | null; entryId: string | null; lastChangeAt: number | null }`, `START: SessionState`
  - `onChange(s: SessionState, values: string, now: number): SessionState` — first call sets `baseline` only; values equal to baseline → `entryId: null`; `entryId` set and `now - lastChangeAt >= FREEZE_MS` → `entryId: null`; always `lastChangeAt = now`
  - `onSettle(s: SessionState, values: string, hasResult: boolean, newId: () => string): { state: SessionState; write: string | null }` — no result or values equal to baseline → `write: null`, state unchanged; else `write = entryId ?? newId()` and that id stored
  - `whenText(at: number, now: number): string`
  - `newEntryId(): string` (time + random, base 36; no `crypto.randomUUID`, which needs https)
  - store: `useHistory(slug: string): { entries: HistoryEntry[]; remove: (id: string) => void }`, `saveEntry(slug: string, entry: HistoryEntry): void` — localStorage `utilita:storico`, `useSyncExternalStore`, cached parse like `usePinned`, `storage` event for other tabs, every storage access in try/catch

- [ ] **Step 1: Write the failing tests**

```ts
// rule.test.ts
it('la prima volta fissa il punto di partenza', () =>
  expect(onChange(START, 'a', 0)).toEqual({ baseline: 'a', entryId: null, lastChangeAt: null }));
it('un risultato fermo da un secondo scrive una voce nuova', () => {
  const s = onChange(onChange(START, 'a', 0), 'b', 100);
  expect(onSettle(s, 'b', true, () => 'id1')).toMatchObject({ write: 'id1', state: { entryId: 'id1' } });
});
it('cambiando entro 10 s si aggiorna la stessa voce', () => {
  let s = onSettle(onChange(onChange(START, 'a', 0), 'b', 100), 'b', true, () => 'id1').state;
  s = onChange(s, 'c', 9_000);
  expect(onSettle(s, 'c', true, () => 'id2').write).toBe('id1');
});
it('dopo 10 s fermi la voce resta e ne parte un’altra', () => {
  let s = onSettle(onChange(onChange(START, 'a', 0), 'b', 100), 'b', true, () => 'id1').state;
  s = onChange(s, 'c', 10_100);
  expect(onSettle(s, 'c', true, () => 'id2').write).toBe('id2');
});
it('tornati come all’inizio, la prossima è una voce nuova', () => {
  let s = onSettle(onChange(onChange(START, 'a', 0), 'b', 100), 'b', true, () => 'id1').state;
  s = onChange(s, 'a', 500);
  expect(onSettle(s, 'a', true, () => 'x').write).toBeNull();
  s = onChange(s, 'd', 600);
  expect(onSettle(s, 'd', true, () => 'id2').write).toBe('id2');
});
it('senza risultato non scrive e non perde la voce', () => {
  let s = onSettle(onChange(onChange(START, 'a', 0), 'b', 100), 'b', true, () => 'id1').state;
  s = onChange(s, 'b2', 300);
  expect(onSettle(s, 'b2', false, () => 'x')).toMatchObject({ write: null, state: { entryId: 'id1' } });
});

// when.test.ts (local time)
const now = new Date(2026, 11, 28, 18, 0).getTime();
it.each([
  [new Date(2026, 11, 28, 15, 42), 'oggi 15:42'],
  [new Date(2026, 11, 27, 9, 10), 'ieri 9:10'],
  [new Date(2026, 11, 3, 12, 0), '3 dic'],
  [new Date(2025, 11, 3, 12, 0), '3 dic 2025'],
])('%s', (d, text) => expect(whenText(d.getTime(), now)).toBe(text));

// entries.test.ts
it.each(['{', 'null', '[]', '"x"', '{"sconto":"x"}', '{"sconto":[{"id":1}]}'])('rovinato: %s', (raw) =>
  expect(Object.values(parseHistory(raw)).flat()).toEqual([]));
it('tiene le voci buone e scarta le altre', () => { /* one valid + one without values → 1 */ });
it('upsert: stessa id sostituita e in cima', () => { /* [a, b] + b' → [b', a] */ });
it('al più 20, escono le più vecchie', () => { /* 20 entries + new → 20, last dropped */ });
it('removeEntry', () => { /* [a, b] - a → [b] */ });
```

- [ ] **Step 2: Run and watch it fail**

Run: `cd apps/web && bunx vitest run src/features/utilita/history`
Expected: FAIL (modules not found).

- [ ] **Step 3: Implement** `entries.ts`, `rule.ts`, `when.ts` (Intl it-IT: hour `numeric`, minute `2-digit`; day `numeric` + month `short`, plus year when different), `store.ts`.

- [ ] **Step 4: Run tests and typecheck**

Run: `cd apps/web && bunx vitest run src/features/utilita && bunx tsc --noEmit`
Expected: PASS.

- [ ] **Step 5: Commit** `feat(utilita): regole e archivio dello storico`

### Task 5: History in every utility (session, list, page, window)

**Files:**
- Create: `apps/web/src/features/utilita/history/ToolSession.tsx`
- Create: `apps/web/src/features/utilita/history/ToolHistory.tsx`
- Create: `apps/web/src/lib/words.ts` (move `theNumber` here from `features/volantini/preset/ShowAll.tsx`, which imports it)
- Modify: `apps/web/src/features/utilita/components/kit.tsx`, `Shopping.tsx`, `Money.tsx`, `Kitchen.tsx`, `Converters.tsx`, `Energy.tsx`, `Home.tsx`
- Modify: `apps/web/src/routes/utilita/$slug.tsx`, `apps/web/src/features/utilita/panel/ToolsWindow.tsx`
- Create: `apps/web/e2e/utilita-storico.spec.ts`; Modify: `apps/web/e2e/utilita.spec.ts` (calculator test)

**Interfaces:**
- Consumes: Task 4 (all), Task 2 (`entrySummary`, `rowsFrom`).
- Produces:
  - `ToolSession({ slug, restore, children }: { slug: string; restore: Record<string, unknown> | null; children: ReactNode })` — mounted with `key` = the run counter, so «Ricomincia» and restoring start a new session
  - `useToolState<T>(key: string, initial: T, parse?: (v: unknown) => T | null): [T, Dispatch<SetStateAction<T>>]` — starts from `restore[key]` when `parse` accepts it (default: same `typeof` as `initial`); outside a session it is plain `useState`
  - `useToolField(field: { kind: 'input' | 'result'; label: string; text: string | null; muted?: boolean }): void`
  - `useToolSummary(summary: { result: string; detail: string } | null): void` — replaces the generic summary for that tool
  - `useManualHistory(): (entry: { values: Record<string, unknown>; result: string; detail: string }) => void` — turns off automatic entries for that tool; each call saves a new entry
  - `useRestored(): boolean`
  - `ToolHistory({ slug, onRestore }: { slug: string; onRestore: (entry: HistoryEntry) => void })`

Session behaviour: values from `useToolState` are written to a ref during render, their effect tells the session; the session ignores calls whose `JSON.stringify(values)` is unchanged, applies `onChange`, restarts a `SETTLE_MS` timer (not in manual mode); on fire it builds the summary (override, else generic) and applies `onSettle`; a `write` saves `{ id, at: Date.now(), values, result, detail }` with `saveEntry`. On unmount a pending timer fires immediately. Generic summary: results with text and not muted → `result` = «label: text» joined « · » (text alone without label); none → no result. `detail` = inputs with text, label without a trailing « (…)», «label text» joined « · ». Kit: `NumberField` (text = trimmed value), `SelectField` (text = the option's label), `Result` (text only when `value` is a string or number) call `useToolField`.

`ToolHistory`: `<section aria-labelledby>` with `<h3 tabIndex={-1}>` title (by slug: confronta-prezzi «Confronti fatti»/«confronti», calcolatrice «Conti fatti»/«conti», else «Calcoli fatti»/«calcoli»); empty → `<p>` «Ancora nessuno: i calcoli che fai restano qui.»; else `<ul aria-labelledby>` of the first `SHOWN_ENTRIES` (or all), each `<li>` = a full-width button (bold `result`, under it text-xs muted `detail` and `whenText(at, Date.now())`, `gap-1`) that calls `onRestore`, plus an icon × button `aria-label={`Togli dallo storico: ${result}`}`; after × the focus goes to the next entry's button, else the previous, else the heading; then «Mostra tutti ${theNumber(n)} ${noun}» / «Mostra meno» (ghost, sm) when more than 5.

Wiring: page `$slug.tsx` keeps `{ run, restore }`; «Ricomincia» → `{ run + 1, restore: null }`; `ToolHistory` (below «Ricomincia», in the `max-w-md` column) `onRestore` → `{ run + 1, restore: entry.values }`; the focus stays on the clicked entry. `ToolsWindow`: `runs` becomes `Record<string, { run: number; restore: Record<string, unknown> | null }>`; each opened slug renders `<ToolSession key={run} …><Body /></ToolSession>` and its `ToolHistory` under it, in the same hidden-when-not-shown container.

Tools: every `useState` holding a field value becomes `useToolState('<variable name>', <same initial>)`. `ConfrontaPrezzi`: `useToolState('rows', initialRows, rowsFrom)`, next id = max id + 1, `useToolSummary(entrySummary(rows, cmp))`. `Calcolatrice`: `useToolState('expression', '')`, `useManualHistory()`; Enter saves `{ values: { expression: plain.format(value) }, result: precise.format(value), detail: expression.trim() }` and its own «Conti fatti» list goes away; with `useRestored()` it focuses its input on mount.

- [ ] **Step 1: Write the failing e2e** `e2e/utilita-storico.spec.ts` (list = `page.getByRole('list', { name })`):
  - «una voce da sola, aggiornata, che resta ricaricando»: `/utilita/che-sconto`, empty text visible; fill 2,49 / 1,79 → list «Calcoli fatti» has 1 item containing «28,1%» and «Prezzo prima 2,49»; change «Prezzo ora» to 1,69 → still 1 item, now «32,1%»; reload → still there.
  - «riaprire una voce e toglierla»: from that state click «Ricomincia» → fields empty, item stays; click the item → «Prezzo ora (€)» has 1,69, the item button is focused; click «Togli dallo storico: …» → empty text visible.
  - «dopo 10 secondi fermi parte una voce nuova»: `page.clock.install()` before `goto`; fill 2,49 / 1,79; `page.clock.runFor(1_500)`; 1 item; `runFor(10_000)`; fill «Prezzo ora» 1,59; `runFor(1_500)` → 2 items.
  - «si salva anche uscendo subito»: fill 10 / 20 in «Sconto» and click «Ricomincia» at once → 1 item.
  - «pagina e finestra scrivono voci diverse»: `/utilita/sconto`, fill 10/20; open the window (button «Utilità»), search «sconto», open «Sconto», fill 50/10 → the page's list (scoped to `page.getByRole('main')`) has 2 items.
  - «Quale conviene? nello storico»: 1,29 · 1 l / 0,75 · 500 ml → list «Confronti fatti» item contains «Conviene il 1°: 1,29 € al litro» and «1 l a 1,29 € · 500 ml a 0,75 €».
  - «storico rovinato»: `page.addInitScript(() => localStorage.setItem('utilita:storico', '{rotto'))`, `/utilita/sconto` → empty text, fill 10/20 → 1 item.
  Update the calculator test in `utilita.spec.ts`: the list «Conti fatti» item contains «6,08» and «2x1,29 + 3,50»; clicking it puts 6,08 back and focuses the input.

- [ ] **Step 2: Run and watch it fail**

Run: `cd apps/web && bun run build > /tmp/claude-1000/s/368742847743/scratchpad/build.log 2>&1; bunx playwright test e2e/utilita-storico.spec.ts --reporter=line`
Expected: FAIL (no list «Calcoli fatti»).

- [ ] **Step 3: Implement** `words.ts` move, `ToolSession.tsx`, `ToolHistory.tsx`, kit registrations, page and window wiring, the tool conversions.

- [ ] **Step 4: Run tests**

Run: `cd apps/web && bunx vitest run && bunx tsc --noEmit && bun run build > /tmp/claude-1000/s/368742847743/scratchpad/build.log 2>&1 && bunx playwright test e2e/utilita.spec.ts e2e/utilita-pannello.spec.ts e2e/utilita-storico.spec.ts e2e/volantini-preset*.spec.ts --reporter=line`
Expected: PASS (the preset specs cover `theNumber` after the move).

- [ ] **Step 5: Look at it**: temporary screenshot of a tool page with 3 entries and of the window with entries, light and dark; delete the spec.

- [ ] **Step 6: Commit** `feat(utilita): storico in ogni utilità`

### Task 6: Remove the Quale conviene app

**Files:**
- Delete: `apps/web/src/features/quale-conviene/`, `apps/web/src/routes/quale-conviene/` (all current files), `apps/web/e2e/quale-conviene.spec.ts`
- Create: `apps/web/src/routes/quale-conviene/index.tsx`, `apps/web/src/routes/quale-conviene/$.tsx` (redirect; check with Context7 how TanStack Router matches `/quale-conviene` vs `/quale-conviene/x` and whether one splat file covers both — then keep one file if it does)
- Modify: `apps/web/src/apps.ts`, `packages/ui/src/styles/themes.css`, `apps/web/src/theme-contrast.test.ts` (`THEMES`), `packages/i18n/src/locales/it/common.json` (`subapps.quale-conviene`), `biome.json` (override for the two dirs), `apps/web/playwright.config.ts` (readiness `url: \`${BASE_URL}/\``), `apps/web/e2e/home.spec.ts` (drop the row), `apps/web/e2e/utilita-pannello.spec.ts` (start page `/depuratore`, URL check `/\/depuratore$/`), comments naming quale-conviene in `lib/calc/index.ts`, `lib/calc/data.ts`, `features/dispensa/lib/stock.ts`, `packages/db/src/schema.ts`
- Modify: `CLAUDE.md`

Redirect: `beforeLoad: () => { throw redirect({ to: '/utilita/$slug', params: { slug: 'confronta-prezzi' }, replace: true }); }`.

CLAUDE.md: remove the «Sotto-app "Quale conviene"» section, moving its still-true repo-wide lines (`exactOptionalPropertyTypes` active, e2e against the production SSR build without secrets) to «Toolchain»/«Site-wide»; drop `.theme-quale-conviene` from the theme list; in «App Utilità» describe «Quale conviene?» (units per use, unit that follows, unit in the quantity, verdict on top, `qualeConviene.ts`) and the history (`features/utilita/history/`, `ToolSession`/`useToolState`/`useToolField`/`useToolSummary`/`useManualHistory`, the entry rule with 1 s and 10 s, localStorage `utilita:storico`, 20 per utility, 5 shown, `ToolHistory` outside the remounted body); mention the `/quale-conviene` redirect.

- [ ] **Step 1: Write the failing e2e** in `e2e/utilita.spec.ts`: «il vecchio indirizzo di Quale conviene porta all’utilità»: `goto('/quale-conviene')` and `goto('/quale-conviene/detersivo-lavatrice')` → URL `/utilita/confronta-prezzi$`, heading «Quale conviene?».

- [ ] **Step 2: Run and watch it fail**

Run: `cd apps/web && bun run build > /tmp/claude-1000/s/368742847743/scratchpad/build.log 2>&1; bunx playwright test e2e/utilita.spec.ts -g "vecchio indirizzo" --reporter=line`
Expected: FAIL (old app page, URL stays `/quale-conviene`).

- [ ] **Step 3: Delete and edit** as listed; `bun run build` regenerates `routeTree.gen.ts`.

- [ ] **Step 4: Full check**

Run: `cd /home/giacomo/Workspace/risparmio-casa && bun run check > /tmp/claude-1000/s/368742847743/scratchpad/check.log 2>&1; echo check=$?; grep -E "Tasks:|passed|failed" /tmp/claude-1000/s/368742847743/scratchpad/check.log | tail -5`
Expected: `check=0`, all tasks successful, e2e all passed. `grep -rn "quale-conviene" apps packages biome.json --include=* -l` lists only the redirect routes, `routeTree.gen.ts` and the utilità slug uses.

- [ ] **Step 5: Commit** `chore: via l’app Quale conviene, il vecchio indirizzo porta all’utilità`
