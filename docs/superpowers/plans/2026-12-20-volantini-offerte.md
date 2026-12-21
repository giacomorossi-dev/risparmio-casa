# Volantini, parte 1: regole di ricerca e pagina Offerte — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** search rules with a web-search syntax (`pizza or italpizza -buitoni`) shared by API and browser, and a single `/volantini` page with the tabs Offerte, Volantini and Lista della spesa, styled as the approved prototype, replacing Risultati, Preset and Lista.

**Architecture:** `@rc/dc/model` gets a parser and matcher for rules (`rules.ts`); `filterProducts` in `@rc/dc/server` and the API search use it instead of substring matching. The web page keeps `VolantiniProvider` as the single state owner; the prototype's components move from `features/volantini/prova/` into feature folders, with tests for the pure helpers, and the old pages and components go away. The tab is a search param of `/volantini`.

**Tech Stack:** Node 26 (erasable TS only in `services/api` and the packages it imports, `@rc/dc/model` included), Hono + zod-openapi, drizzle/Postgres, vitest, React 19 + TanStack Start, `@rc/ui` (Base UI wrappers), Tailwind 4, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-20-volantini-flusso-design.md` (Parte 1 and "L'aspetto").

## Global Constraints

- Syntax: every word matches **from the start of a word** of the product name; case and accents don't count; any non letter/digit separates words. Space = AND, `or`/`OR` = alternatives (binds looser than space), `-word` / `-"phrase"` excludes, `"phrase"` = consecutive words, no parentheses, unclosed quote runs to the end. **Never an error.** No word to search (empty, only exclusions, only punctuation) → finds nothing, and the editor says so.
- **Ruling (plan):** exclusions apply to the whole rule, not only to their `or` branch: the owner's sentence is "contiene pizza, italpizza o regina **ma non** buitoni" and the spec's own description reads "trova pizza, italpizza o regina; esclude buitoni". The spec's syntax section is updated to say so in Task 1.
- Max price: offers with price ≤ max pass; with a max, offers without a price don't.
- A product matching several rules shows under each, each with its own max price.
- A rule is `{ name, expression?, maxPrice? }`; missing/blank expression = the name. No data migration. `burro,4` disappears: max price has its own field.
- UI copy (verbatim): tabs "Offerte", "Volantini", "Lista della spesa"; "Cosa cerco"; rows "Preset", "Negozi", "Prodotti"; "Modifica", "Nuovo preset"; "Aggiungi un prodotto"; "Aggiungi" / "In lista"; "Offerte di N volantini della spesa già letti." + "M ancora da leggere"; "fino al 24/12"; "pag. N"; "Cerca volantini nuovi"; "Da spendere"; "Leggi", "Annulla", "Riprova", "Leggi comunque".
- Look: Barlow Condensed 600/700 (`@fontsource/barlow-condensed`) for title, tabs, rule titles, prices, totals; Inter (`@fontsource-variable/inter`) everywhere on the site; prices `tabular-nums`. `.theme-volantini`: light `--primary: oklch(0.575 0.205 28)`, dark `oklch(0.68 0.18 28)`, `--accent` pale pink; `#FEE252` only on the lowest price across stores and on the "saltato" label. Page background unchanged.
- Dialogs, menus and popups opened from a sub-app carry its theme.
- Apps import UI only from `@rc/ui/components/<name>` wrappers.
- Opening Volantini writes nothing until state is loaded.
- No test touches dc, Photon or Ollama. DB tests use `describeWithTestDb`/`testDb()`.
- e2e mocks the whole API in the browser (`apps/web/e2e/volantini-mock.ts`).
- Every task ends with `bunx biome check` clean on touched files and `tsc --noEmit` in touched workspaces; the last task runs `bun run check`.

## Review Focus

1. Expressions people actually type by mistake: `pizza or`, `or`, `""`, `-`, `pizza -`, `"pizza` → no crash, sensible result (Task 1 tests).
2. Names with apostrophes and joined words: `L'Oréal`, `Coca-Cola`, `Sapori&Idee`, `24X38` → `oreal`, `l'oreal`, `coca-cola`, `24x38` all match (Task 1 tests).
3. Two rules with the same name after case/accents folding (`Caffè`, `caffe`) would merge their sections: adding or renaming to a taken name is refused with a message (Task 1 `sameRuleName`, Task 6 e2e).
4. A preset whose retailers have no read flyers yet, or flyers without `retailerSlug`: Offerte shows the status line and no results instead of an endless spinner; the Volantini tab filter groups by retailer name (Task 6/7 e2e).
5. An unknown `?scheda=` value or a bookmarked old URL (`/volantini/preset`, `/volantini/lista`) → the Offerte tab / the right tab, not a 404 (Task 5 e2e).

---

### Task 1: Rule syntax in `@rc/dc/model`

**Files:**
- Create: `packages/dc/src/model/rules.ts`, `packages/dc/src/model/rules.test.ts`
- Modify: `packages/dc/src/model/types.ts` (`ProductQuery`), `packages/dc/src/model/index.ts` (export), spec syntax line on exclusions

**Interfaces:**
- Produces:
  - `ProductQuery { name: string; expression?: string | undefined; maxPrice?: number | undefined }`
  - `interface Term { words: readonly string[]; text: string }` — `words` folded, `text` as typed (no quotes, trimmed)
  - `interface ParsedRule { any: readonly (readonly Term[])[]; none: readonly Term[] }`
  - `foldWords(s: string): string[]` — lowercase, NFD without combining marks, split on `/[^\p{L}\p{N}]+/u`, empties dropped
  - `parseRule(expression: string): ParsedRule`
  - `matchesRule(productName: string, rule: ParsedRule): boolean`
  - `describeRule(rule: ParsedRule): string`
  - `ruleExpression(q: ProductQuery): string` — `q.expression?.trim() || q.name.trim()`
  - `interface CompiledRule { label: string; rule: ParsedRule; maxPrice?: number | undefined }`
  - `compileRules(products: readonly ProductQuery[]): CompiledRule[]` — label = trimmed name; blank names dropped
  - `sameRuleName(a: string, b: string): boolean` — equal after `foldWords(...).join(' ')`

- [ ] **Step 1: Write the failing tests** in `rules.test.ts`:

```ts
const words = (r: ParsedRule) => ({
  any: r.any.map((alt) => alt.map((t) => t.words)),
  none: r.none.map((t) => t.words),
});
test.each([
  ['pizza', [[['pizza']]], []],
  ['pizza margherita or regina', [[['pizza'], ['margherita']], [['regina']]], []],
  ['pizza OR regina', [[['pizza']], [['regina']]], []],
  ['pizza -buitoni', [[['pizza']]], [['buitoni']]],
  ['"pizza margherita"', [[['pizza', 'margherita']]], []],
  ['-"pizza margherita" pizza', [[['pizza']]], [['pizza', 'margherita']]],
  ['"pizza marg', [[['pizza', 'marg']]], []],
  ['or pizza or or', [[['pizza']]], []],
  ['Caffè', [[['caffe']]], []],
  ['coca-cola', [[['coca', 'cola']]], []],
  ['pizza -', [[['pizza']]], []],
  ['', [], []], ['-buitoni', [], [['buitoni']]], ['!! ""', [], []],
])('parseRule(%j)', (input, any, none) => expect(words(parseRule(input))).toEqual({ any, none }));

test.each([
  ['gelato', 'Gelato CARTE D’OR tartufo', true],
  ['gelato', 'Calzone surgelato Schär', false],
  ['gelato', 'Gelati Sammontana', false],
  ['gelat', 'Gelati Sammontana', true],
  ['caffe', 'Caffè Lavazza Qualità Rossa', true],
  ['pizza or italpizza or regina -buitoni', 'Pizza Buitoni margherita', false],
  ['pizza or italpizza or regina -buitoni', 'PIZZA 24X38 ITALPIZZA salamino', true],
  ['pizza or italpizza or regina -buitoni', 'Regina Buitoni', false],
  ['"pizza margherita"', 'Pizza Margherita Cameo', true],
  ['"pizza margherita"', 'Margherita pizza', false],
  ['pizza margherita', 'Margherita pizza', true],
  ['oreal', 'L’Oréal gel', true], ["l'oreal", "L'Oréal gel", true],
  ['24x38', 'PIZZA 24X38 ITALPIZZA', true],
  ['sapori&idee', 'Burro Sapori&Idee Conad', true],
  ['', 'pizza', false], ['-buitoni', 'pizza', false],
])('matchesRule(%j, %j) = %s', (expr, name, expected) =>
  expect(matchesRule(name, parseRule(expr))).toBe(expected));

test.each([
  ['pizza or italpizza or regina -buitoni', 'trova pizza, italpizza o regina; esclude buitoni'],
  ['pizza margherita or regina', 'trova pizza e margherita oppure regina'],
  ['"pizza margherita" -cameo -buitoni', 'trova «pizza margherita»; esclude cameo e buitoni'],
  ['Caffè', 'trova caffè'],
  ['', 'non trova niente: scrivi almeno una parola da cercare'],
  ['-buitoni', 'non trova niente: scrivi almeno una parola da cercare'],
])('describeRule(%j)', (expr, text) => expect(describeRule(parseRule(expr))).toBe(text));

test('compileRules: expression or name, trimmed label, blank names dropped', () => {
  const rules = compileRules([{ name: ' pizza ' }, { name: 'gel', expression: 'gelat -surgel', maxPrice: 4 }, { name: ' ' }]);
  expect(rules.map((r) => [r.label, r.maxPrice])).toEqual([['pizza', undefined], ['gel', 4]]);
  expect(matchesRule('Gelati Sammontana', rules[1]!.rule)).toBe(true);
});
test('sameRuleName ignores case, accents and spacing', () => {
  expect(sameRuleName('Caffè ', 'caffe')).toBe(true);
  expect(sameRuleName('pizza', 'pizze')).toBe(false);
});
```

- [ ] **Step 2: Run** `bunx vitest run src/model/rules.test.ts` in `packages/dc` — Expected: FAIL, module not found.
- [ ] **Step 3: Implement `rules.ts`.** Tokenizer, one pass over the string: whitespace ends a token; `"` opens a phrase up to the next `"` or the end; `-` at the start of a token marks it excluded; a bare token `or` (any case) closes the current alternative. Each token's text goes through `foldWords`; no words → token dropped; several words (phrase, or `coca-cola`) → one term with all of them. Empty alternatives dropped. Matching: name words = `foldWords(name)`; a term matches when at some index `i` every `term.words[k]` is a prefix of `nameWords[i + k]`; rule matches when `any` is non-empty, some alternative has all its terms, and no `none` term matches. Description: a phrase as `«text»`, terms of one alternative joined with ` e `; alternatives joined with `, ` and ` o ` before the last, or with ` oppure ` when any alternative has more than one term; exclusions after `; esclude ` joined with `, ` and ` e ` before the last; term text lowercased with `toLocaleLowerCase('it')` (accents kept).
- [ ] **Step 4: Run** the same command — Expected: PASS. Then in the spec, under "La sintassi → Regole", change the `-parola` line to: "`-parola` o `-"frase"` esclude, per tutta la regola: `pizza or regina -buitoni` non trova né le pizze né le regine Buitoni."
- [ ] **Step 5: Commit** `feat(volantini): regole di ricerca con la sintassi dei motori di ricerca`.

### Task 2: API search with rules, `expression` stored, level readable

**Files:**
- Modify: `packages/dc/src/server/flyers.ts` (`filterProducts`; remove `normalizeQueries`, `NormalizedQuery`, `matches`), `packages/dc/src/server/index.ts`, `packages/dc/src/server/scrapers.test.ts`
- Modify: `services/api/src/modules/volantini/flyer-store.ts` (`search`), `flyer-store.test.ts`, `schemas.ts` (rule schema with `expression`; `VolantiniLevelSchema` response), `router.ts` (`GET /queue/level`), `router.flyers.test.ts`, `packages/db/src/schema.ts` (`JsonProductQuery.expression?: string | undefined`)
- Regenerate: `services/api/openapi.json` (`cd services/api && bun run scripts/emit-openapi.ts`), `packages/api-client/src/schema.gen.ts` (`cd packages/api-client && bun run generate`)

**Interfaces:**
- Consumes: `compileRules`, `matchesRule`, `CompiledRule` (Task 1)
- Produces: `filterProducts(page: FlyerPage, rules: readonly CompiledRule[]): FlyerPage` — one product copy per matching rule, `query` = rule label; `GET /api/volantini/queue/level` → `200 { level: DownloadLevel }`; `POST /search` and `PUT /presets` accept `expression` on each product.

- [ ] **Step 1: Write the failing tests.**
  - `scrapers.test.ts` (`filterProducts`, rewritten on `compileRules`): `'gelato'` keeps "Gelato Algida" and drops "Calzone surgelato"; `'pizza -buitoni'` drops "Pizza Buitoni"; rules `[{name:'pizza', maxPrice: 2}, {name:'margherita'}]` on "Pizza Margherita 3,50 €" → one copy with `query: 'margherita'` only; on "Pizza Margherita 1,50 €" → two copies, `query` `'pizza'` then `'margherita'`; with a max, `price: null` is dropped.
  - `flyer-store.test.ts`: `search('a', [lidl], [{ name: 'pizze', expression: 'pizza -buitoni' }])` returns only the non-Buitoni pizza, `query: 'pizze'`; `[{name:'gelato'}]` does not return a stored "surgelato" product.
  - `router.flyers.test.ts`: `GET /api/volantini/queue/level` → `200 { level: 'medium' }` with a fake queue whose `level()` resolves `'medium'`; `PUT /presets` with `products: [{ name: 'pizza', expression: 'pizza -buitoni' }]` then `GET /state` returns the same `expression` (DB test).
- [ ] **Step 2: Run** `bunx vitest run src/server/scrapers.test.ts` in `packages/dc` and `bunx vitest run src/modules/volantini` in `services/api` — Expected: FAIL (old matcher keeps "surgelato"; level route 404; expression stripped by zod).
- [ ] **Step 3: Implement.** `search` builds `compileRules(products)` once. Shared zod `productQuerySchema = z.object({ name: z.string(), expression: z.string().optional(), maxPrice: z.number().finite().optional() })` used by the search body and the preset schema. Level route reuses `VolantiniLevelBodySchema` as its 200 body. Regenerate OpenAPI and the client.
- [ ] **Step 4: Run** the two commands, then `tsc --noEmit` in `packages/dc`, `services/api`, `apps/web` — Expected: PASS; web may now fail only where it imported `normalizeQueries` (none expected).
- [ ] **Step 5: Commit** `feat(volantini): la ricerca usa le regole; espressione salvata nel preset; livello leggibile`.

### Task 3: Theme, fonts and themed popups site-wide

**Files:**
- Modify: `packages/ui/src/styles/themes.css` (`.theme-volantini`, `.dark .theme-volantini`), `apps/web/src/routes/__root.tsx` (theme class also on `<body>`; import `@fontsource-variable/inter`), `packages/ui/src/styles/globals.css` (`--font-sans: "Inter Variable", "Inter", system-ui, sans-serif`)
- Create: `apps/web/src/features/volantini/volantini.css` (from `prova/prova.css`, classes renamed `vl-display`, `vl-fan`, `vl-receipt`, `vl-receipt-shadow`, `vl-dots`, `vl-bump`; `--vl-yellow: #fee252`, `--vl-yellow-text: #3b1d0e` defined on `.theme-volantini`; no `.prova-tema` override)
- Test: `apps/web/e2e/volantini.spec.ts` (new test, see Step 1)

**Interfaces:**
- Produces: CSS classes above; `DISPLAY = 'vl-display'` exported from `apps/web/src/features/volantini/components/Price.tsx` (Task 4).

- [ ] **Step 1: Write the failing e2e test** `il menu del preset ha il tema di Volantini`: open `/volantini`, open the "Preset" select, read `getComputedStyle(listbox).getPropertyValue('--primary')` → contains `0.575`.
- [ ] **Step 2: Run** `bunx playwright test e2e/volantini.spec.ts -g "tema"` in `apps/web` — Expected: FAIL (portal outside the themed div; old color). (It can only run once Task 5 has the select; if so, run it at the end of Task 5 and record that here.)
- [ ] **Step 3: Implement.** Theme values from Global Constraints; dark `--primary-foreground: oklch(0.16 0.02 28)`, `--accent: oklch(0.32 0.07 28)`, `--accent-foreground: oklch(0.93 0.04 28)`, `--ring` = primary. `RootDocument` computes `themeForPath(pathname)` like `RootComponent` and adds `theme-<key>` to `<body>`; the wrapper div keeps its class. `theme-color` meta untouched.
- [ ] **Step 4: Run** the e2e test (or defer as said) and `bun run build` in `apps/web` — Expected: PASS, build ok.
- [ ] **Step 5: Commit** `feat(ui): rosso volantino, Inter in tutto il sito, popup col tema della sotto-app`.

### Task 4: Pure helpers of the Offerte page, with tests

**Files:**
- Create (moved from `prova/`, with tests): `apps/web/src/features/volantini/lib/sameProduct.ts` + `.test.ts`, `lib/price.ts` + `.test.ts`, `lib/offerFilters.ts` + `.test.ts`, `components/Price.tsx` (from `prova/Prezzo.tsx`: `DISPLAY`, `Price`, `UnitPriceText`; `TEMA` dropped)
- Modify: `apps/web/src/features/volantini/lib/searchBlocker.ts` + test (copy for the new page)

**Interfaces:**
- Produces:
  - `sameProducts(rows: readonly RowData[]): SameProduct[]`, `SameProduct { key: string; name: string; offers: RowData[]; low: number | null }`, `calmTitle(s: string): string` (`startsAWord` is deleted: the server matches now)
  - `priceParts`, `euro(n: number): string`, `unitPrice(name: string, price: number | null): { value: number; per: 'kg' | 'l' } | null`
  - `interface OfferFilter { text: string; hiddenShops: ReadonlySet<string>; validUntil: string | null }`, `NO_OFFER_FILTER`, `filterOffers(rows: readonly RowData[], f: OfferFilter): RowData[]`, `shopsOf(rows): string[]` (distinct `flyerName`, sorted `it`)

- [ ] **Step 1: Write the failing tests.**
  - `sameProduct.test.ts`: three rows "Detersivo per Lavastoviglie Pril Excellence Premium 5 in 1, 16 capsule" (Conad, Conad City) and "DETERSIGIVO PER LAVASTOVIGLIE PRIL EXCELLENCE PREMIUM 5 in 1, 16 capsule" (Spazio Conad) → one product, 3 offers, name the one with lowercase letters; "PIZZA 24X38 ITALPIZZA salamino 550 g" and "PIZZA 26X38 ITALPIZZA prosciutto 570 g" → two products; same product twice in one `flyerName` at 1,99 and 2,49 → one offer at 1,99; products sorted by `low`, `null` last; `calmTitle('BUONE FESTE') === 'Buone feste'`, `calmTitle('Buone Feste') === 'Buone Feste'`.
  - `price.test.ts`: `unitPrice('Gelato 500 g', 2.69)` → `{ value: 5.38, per: 'kg' }`; `'Cura Lavastoviglie 250 ml', 1.19` → `{ value: 4.76, per: 'l' }`; `'Pizza 24x38'` → `null`; `euro(1.5) === '1,50 €'`.
  - `offerFilters.test.ts`: text `'italp'` keeps "PIZZA ITALPIZZA" (substring, accents/case folded); hidden `Conad` drops Conad rows only; `validUntil: '2026-12-25'` drops `'2026-12-24'`, keeps `'2026-12-31'` and `null`; `shopsOf` dedupes and sorts.
  - `searchBlocker.test.ts`: `downloaded === 0` → `'Nessun volantino ancora letto per questi negozi'`.
- [ ] **Step 2: Run** `bunx vitest run src/features/volantini/lib` in `apps/web` — Expected: FAIL (new files missing, old copy).
- [ ] **Step 3: Implement** by moving the prototype code (`sameProduct.ts`, `price.ts` already behave as tested) and writing `offerFilters.ts`.
- [ ] **Step 4: Run** the same command — Expected: PASS.
- [ ] **Step 5: Commit** `feat(volantini): stesso prodotto fra insegne, prezzo al chilo e filtri delle offerte, con test`.

### Task 5: The `/volantini` page frame: header, tabs, state for all presets

**Files:**
- Modify: `apps/web/src/routes/volantini/route.tsx` (provider + header + `Outlet`; imports Barlow fonts and `volantini.css`), `routes/volantini/index.tsx` (tabs + panels, `validateSearch` with `scheda`), `routes/volantini/preset.tsx` and `lista.tsx` (redirect to `/volantini?scheda=offerte` / `?scheda=lista`), `features/volantini/lib/useVolantini.tsx`
- Create: `features/volantini/components/VolantiniHeader.tsx` (title, active count, `LocationPicker`, `QueueStatus`, `CoverFan`), `components/VolantiniTabs.tsx` (tablist with arrow keys, `ListCount` with `vl-bump`)
- Test: `apps/web/e2e/volantini.spec.ts`, `apps/web/e2e/volantini-mock.ts`

**Interfaces:**
- Consumes: `DISPLAY` (Task 4), CSS (Task 3)
- Produces:
  - search param `scheda: 'offerte' | 'volantini' | 'lista'` (default and fallback `'offerte'`); tab ids `vl-tab-<scheda>`, panel id `vl-panel`
  - `Volantini` context changes: `flyers` covers the retailers of **all** presets (known slugs, deduped); new `activeFlyers: SavedFlyer[]` (those whose `retailerSlug` is in the active preset); `downloaded` counts read flyers of the active preset only; new `previewRule(rule: ProductQuery): Promise<number | null>` (POST `/search` with the active preset's place and retailers and `[rule]`; number of products found; `null` when blocked or failed)

- [ ] **Step 1: Write the failing e2e tests** (replace the old navigation tests): `apre Volantini senza salvare nulla` (no PUT before state loads, as today); `le schede si cambiano con clic e frecce, e stanno nell'indirizzo` (click "Volantini" → URL has `scheda=volantini`; ArrowRight from it selects "Lista della spesa"); `un indirizzo vecchio o sbagliato apre la scheda giusta` (`/volantini/lista` → "Lista della spesa" selected; `/volantini?scheda=boh` → "Offerte" selected); `la coda in lettura si vede in alto e porta a Volantini` ("Lettura 3/12" button → Volantini tab).
- [ ] **Step 2: Run** `bunx playwright test e2e/volantini.spec.ts` in `apps/web` — Expected: the new tests FAIL.
- [ ] **Step 3: Implement** the frame from `routes/prova-volantini.tsx` (header, `QueueStatus`, `Ventaglio` → `CoverFan`, `Tabs`, `ListCount`), switching tab state to the search param via `useNavigate({ search })`. Panels are placeholders for the tabs of Tasks 6–7 (render the prototype components from `prova/` until then). Keep `loadError` + "Riprova", `save.error` and the location overlay of today's `route.tsx`.
- [ ] **Step 4: Run** the e2e file — Expected: the new tests PASS (old tests about removed pages may fail; they are rewritten in Tasks 6–7).
- [ ] **Step 5: Commit** `feat(volantini): pagina unica con le schede e l'intestazione col ventaglio`.

### Task 6: Offerte tab with rules, rule editor and filters

**Files:**
- Create: `features/volantini/offerte/OfferteTab.tsx` (status line, filters, sections), `offerte/SearchSetup.tsx` ("Cosa cerco"), `offerte/RuleBar.tsx` (chips + add input), `offerte/RuleEditor.tsx` (popover), `offerte/OfferFilters.tsx`, `offerte/RuleResults.tsx` (`RuleResults`, `ProductItem`, `OfferRow`, `AddButton`), `components/RetailerLogo.tsx`, `lib/dates.ts` (`dayMonth`)
- Modify: `routes/volantini/index.tsx` (panel), `e2e/volantini.spec.ts`, `e2e/volantini-mock.ts`

**Interfaces:**
- Consumes: `parseRule`, `describeRule`, `ruleExpression`, `sameRuleName` (Task 1); `sameProducts`, `filterOffers`, `shopsOf`, `Price`, `UnitPriceText` (Task 4); `previewRule`, `activeFlyers` (Task 5)
- Produces: `RetailerLogo({ r, className })`, `dayMonth(iso: string | null): string | null`, `RuleBar({ rules, onChange, labelledBy })` (reused by the preset editor)

- [ ] **Step 1: Write the failing e2e tests:** `cerca da solo e mostra una sezione per regola` (mock SEARCH; section headings by rule name; product names; prices); `ogni offerta ha "pag. N" che apre il volantino a quella pagina`; `dice quanti volantini sono letti e quanti mancano` ("Offerte di 2 volantini della spesa già letti." and "1 ancora da leggere" → Volantini tab); `aggiunge un'offerta alla lista` ("Aggiungi" → "In lista", PUT shopping-list body has the item, tab count 1); `una regola con esclusione` (click chip "pizza" → editor; type `pizza -buitoni` in "Cosa cercare"; sees "trova pizza; esclude buitoni" and "trova 3 offerte" from a mocked `/search` that answers by body; Salva → PUT presets has `expression: 'pizza -buitoni'` and the next `/search` body carries it); `una regola senza parole da cercare lo dice` (`-buitoni` → "non trova niente: scrivi almeno una parola da cercare", Salva disabled); `un nome di regola già usato non si aggiunge` (add "Caffè" when "caffe" exists → message "C'è già un prodotto con questo nome"); `filtri: nome, negozi, scadenza` (filter text, a store toggle, a date that hides a 24/12 offer); `un salvataggio fallito si vede`; `cambiare località rifà la ricerca`; `senza preset propone di crearne uno e di importare`.
- [ ] **Step 2: Run** `bunx playwright test e2e/volantini.spec.ts -g "regola|offert|filtri|località|preset"` — Expected: FAIL.
- [ ] **Step 3: Implement** from `prova/Offerte.tsx`, minus `startsAWord`, `parseProduct` and the `burro,4` hint. Rule editor = `Popover` (wrapper `@rc/ui/components/popover`) anchored to the chip, with fields "Nome", "Cosa cercare" (placeholder = the name), "Prezzo massimo" (`inputMode="decimal"`, comma or dot, blank = none), the description from `describeRule` (`aria-live="polite"`), and "trova N offerte" from `previewRule` 250 ms after the last keystroke (`…` while waiting, nothing when `null`); buttons "Togli", "Annulla", "Salva". Adding by name: hint "Scrivi e premi Invio; tocca un prodotto per rifinire la ricerca." Filters row: `Input` "Filtra per nome", one toggle `Button` per shop from `shopsOf(rows)` (`aria-pressed`), date `Input type="date"` labelled "Valide almeno fino al" with a × to clear; filters reset when the preset changes. Sections: rule name as heading, "N prodotti"/"nessuna offerta", first 5 products and first 3 shops, "Mostra altri N prodotti", "Altri N negozi". `SelectContent`, `PopoverContent` need no theme class any more (Task 3).
- [ ] **Step 4: Run** the e2e file — Expected: these tests PASS.
- [ ] **Step 5: Commit** `feat(volantini): scheda Offerte con regole, editor della regola e filtri`.

### Task 7: Volantini tab, preset editor and Lista della spesa tab

**Files:**
- Create: `features/volantini/volantini/FlyersTab.tsx` (from `prova/VolantiniTab.tsx`, plus shop filter, queue bar with Riprendi, paused/stopped messages and error code text from today's `FlyersPanel.tsx`), `features/volantini/components/PresetEditor.tsx` (from `prova/PresetEditor.tsx`, rules via `RuleBar`), `features/volantini/lista/ShoppingTab.tsx` (from `prova/ListaTab.tsx`)
- Modify: `routes/volantini/index.tsx`, `e2e/volantini.spec.ts`

**Interfaces:**
- Consumes: `RetailerLogo`, `dayMonth`, `RuleBar` (Task 6); `calmTitle`, `euro`, `Price`, `DISPLAY` (Task 4); `flyers` for all presets (Task 5)

- [ ] **Step 1: Port the failing e2e tests** of today's file to the new tabs (same assertions, new navigation and labels): flyers with their status on the cover; "Cerca volantini nuovi" asks a scan and shows unread categories; "Leggi i N nuovi" queues them; skipped flyer shows "saltato: non è spesa (da pag. N)" and "Leggi comunque" re-queues; follows a download to read; "Annulla" a download; stopped queue shows the reason and "Riprendi"; error code text between backticks; paused for memory. New: `filtra i volantini per negozio` (two shops from two presets; choosing one hides the other's covers). Preset editor: create and make active; "Duplica" as "Copia di Spesa"; "Elimina" after confirmation; "Negozi" suggestions only stores. List: grouped by shop with "Da spendere"; mark taken; "Togli quelli presi"; empty list → "Vai alle offerte".
- [ ] **Step 2: Run** `bunx playwright test e2e/volantini.spec.ts` — Expected: the ported tests FAIL until the tabs exist.
- [ ] **Step 3: Implement** the three components; the shop filter is a `Select` "Tutti i negozi" + one item per `retailerName` present; flyers without slug still show (no logo).
- [ ] **Step 4: Run** the e2e file — Expected: all Volantini tests PASS.
- [ ] **Step 5: Commit** `feat(volantini): schede Volantini e Lista, editor del preset in una finestra`.

### Task 8: Settings level, cleanup, docs, full check

**Files:**
- Modify: `apps/web/src/routes/impostazioni.tsx` (resource level: three `aria-pressed` buttons "Basso", "Medio", "Alto" with a one-line hint each, GET/PUT `/api/volantini/queue/level`; link "Importa i dati di dove-conviene" to `/volantini/importa`), `packages/i18n/src/locales/it/common.json`, `apps/web/e2e/impostazioni.spec.ts`, `routes/volantini/importa.tsx` (link back to `/volantini`)
- Delete: `routes/prova-volantini.tsx`, `features/volantini/prova/`, and every component/lib no longer imported (expected: `ResultsView`, `ResultsByProduct`, `ResultsSummary`, `PresetsView`, `PresetSummary`, `PresetSelect`, `PresetEditorDialog`, `ProductsChipsInput`, `ShoppingListView`, `VolantiniNav`, `CartButton`, `FlyersPanel`, `RetailerSelect`, `RetailerLogos`, `usePresetEditor`, `lib/products.ts` + test, unused parts of `lib/results.ts` + tests) — confirm each with `grep` before deleting
- Modify: `CLAUDE.md` (Volantini web line: one page with tabs; rules syntax in `@rc/dc/model/rules.ts`; Impostazioni has the level)

- [ ] **Step 1: Write the failing e2e test** `il livello di risorse si legge e si salva` (GET level `low` → "Basso" pressed; click "Alto" → PUT body `{ level: 'high' }`).
- [ ] **Step 2: Run** `bunx playwright test e2e/impostazioni.spec.ts` — Expected: FAIL.
- [ ] **Step 3: Implement**, delete the dead files, update `CLAUDE.md`.
- [ ] **Step 4: Run** `bun run check` at the root — Expected: lint, typecheck, unit tests, build and e2e all green. Then look at `/volantini` in the real dev server (light, dark, 390 px) with the screenshot script and compare with the approved prototype.
- [ ] **Step 5: Commit** `feat(volantini): livello di risorse in Impostazioni; via le pagine vecchie e il prototipo`.
