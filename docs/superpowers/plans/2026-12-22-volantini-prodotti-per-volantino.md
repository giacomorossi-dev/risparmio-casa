# Prodotti per volantino Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** La scheda Volantini mostra quanti prodotti ha trovato ogni volantino, lo stato solo quando serve, e la linguetta senza numero.

**Architecture:** `productCount` nasce in `flyer-store.listForPlace` (conteggio raggruppato su `volantini_flyer_products`), passa da `SavedFlyer` (`@rc/dc/model`) e dallo schema zod/OpenAPI al client generato; il web lo mostra in `FlyersTable.tsx`. `flyerStatus` diventa `string | null`.

**Tech Stack:** Hono + zod-openapi, Drizzle/Postgres, openapi-typescript, React, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-22-volantini-prodotti-per-volantino-design.md`

## Global Constraints

- Campo `productCount: number` (intero ≥ 0) su `SavedFlyer` e su `VolantiniSavedFlyerSchema`.
- Testi: "N prodotti" / "1 prodotto", "Nessun prodotto", colonna "Prodotti", "—" senza pagine lette.
- Test col DB su `risparmiocasa_test` (`describeWithTestDb`); il DB di sviluppo non si tocca.

## Review Focus

- Volantino in lettura: il conto cresce a ogni rilettura dell'elenco, senza "Nessun prodotto" finché non è finito.
- Volantino saltato con prodotti trovati prima del salto: il conto si vede, lo stato resta "Non è spesa".
- Volantino in errore dopo qualche pagina: conto delle pagine lette, stato "Lettura non riuscita".
- Telefono 360 px: la riga di un letto sta in due righe anche con negozio lungo (la riga del negozio si accorcia).
- Molti volantini (decine): un'unica query di conteggio, non una per volantino.

---

### Task 1: productCount dall'API

**Files:**
- Modify: `packages/dc/src/model/downloads.ts`, `services/api/src/modules/volantini/schemas.ts`, `services/api/src/modules/volantini/flyer-store.ts`, `services/api/openapi.json` (rigenerato dal build), `packages/api-client/src/schema.gen.ts` (rigenerato), tutti i letterali `SavedFlyer` (test API, `apps/web/e2e/volantini-mock.ts`, `apps/web/src/features/volantini/lib/flyers.test.ts`)
- Test: `services/api/src/modules/volantini/flyer-store.test.ts`

**Interfaces:**
- Produces: `SavedFlyer.productCount: number`.

- [ ] **Step 1:** test `'listForPlace conta i prodotti salvati di ogni volantino'`: due volantini, 3 prodotti sul primo e 0 sul secondo → `productCount` 3 e 0.
- [ ] **Step 2:** `cd services/api && bunx vitest run src/modules/volantini/flyer-store.test.ts` → FAIL (`productCount` undefined).
- [ ] **Step 3:** campo nel modello e nello schema; in `listForPlace` una query `count(*)` raggruppata per `flyer_id` sugli id elencati (nessuna se l'elenco è vuoto).
- [ ] **Step 4:** stesso comando → PASS; `bun run build` in `services/api` e `bun run generate` in `packages/api-client`; `bunx tsc --noEmit` nei workspace toccati.
- [ ] **Step 5:** commit `feat(volantini): l'API dice quanti prodotti ha ogni volantino`.

### Task 2: la scheda li mostra, "Letto" e il numero della linguetta via

**Files:**
- Modify: `apps/web/src/features/volantini/lib/flyers.ts` (+ test), `apps/web/src/features/volantini/volantini/FlyersTable.tsx`, `apps/web/src/features/volantini/components/VolantiniTabs.tsx`, `apps/web/e2e/volantini.spec.ts`, `apps/web/e2e/volantini-mock.ts`, `CLAUDE.md`

**Interfaces:**
- Consumes: `SavedFlyer.productCount`.
- Produces: `flyerStatus(f): string | null` (null per un letto con prodotti; "Nessun prodotto" per un letto senza); `productsText(n: number): string` ("1 prodotto" / "N prodotti").

- [ ] **Step 1: test che falliscono.** Vitest: `flyerStatus` di un letto con `productCount: 5` → `null`, con 0 → `'Nessun prodotto'`; `productsText(1)` → `'1 prodotto'`, `productsText(292)` → `'292 prodotti'`. E2e (mock: `LIDL.productCount = 42`): intestazioni `['Volantino','Negozio','Fino al','Prodotti','Stato','Azioni']`; riga Lidl contiene "42" e non "Letto"; telefono 360: riga Lidl contiene "42 prodotti", alta < 75; la linguetta Volantini si chiama solo "Volantini".
- [ ] **Step 2:** Vitest e `bun run build && bunx playwright test e2e/volantini -g "<nomi>"` → FAIL.
- [ ] **Step 3:** implementare come da spec.
- [ ] **Step 4:** `bunx playwright test e2e/volantini` e Vitest → PASS; screenshot dati veri (computer, telefono 360).
- [ ] **Step 5:** commit `feat(volantini): prodotti per volantino, stato solo quando serve`.
