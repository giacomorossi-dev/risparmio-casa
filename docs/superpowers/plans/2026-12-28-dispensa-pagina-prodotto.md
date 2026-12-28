# Dispensa: la pagina del prodotto — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** «Nuovo prodotto» e «Modifica» aprono una pagina del prodotto (`/dispensa/nuovo`, `/dispensa/prodotto/$id`) al posto della finestra, con gli stessi campi in tre riquadri.

**Architecture:** Il modulo di `ProductDialog` diventa `ProductForm`, montato da due route sotto il layout `/dispensa` (il `DispensaProvider` resta montato). Il ritorno alla tabella torna indietro nella cronologia se la pagina l'ha aperta la Dispensa (stato della voce di cronologia), altrimenti sostituisce l'indirizzo; il fuoco da dare alla riga passa per il `DispensaProvider`. Le modifiche non salvate le ferma `useBlocker` di TanStack Router.

**Tech Stack:** React 19, TanStack Router/Start 1.17x (`useBlocker`, `ignoreBlocker`, `state` della cronologia), `@rc/ui` (Card, AlertDialog, Button), Playwright con l'API finta (`e2e/dispensa-mock.ts`).

**Spec:** `docs/superpowers/specs/2026-12-28-dispensa-pagina-prodotto-design.md`

## Global Constraints

- Testi esatti: «Torna alla Dispensa»; «Nuovo prodotto»; «Una riga del foglio: serve solo il nome, il resto quando lo sai.»; riquadri «Il prodotto», «Confezione e prezzo», «In dispensa»; «Annulla», «Salva»; «Prodotto non salvato: controlla che l’app sia avviata e riprova.»; avvisi «Salvato «X».» / «Aggiunto «X».» (X = `productLabel`); «Caricamento…»; «Questo prodotto non c’è più.»; conferma «Uscire senza salvare?», «Le modifiche a questo prodotto si perdono.», «Resta», «Esci senza salvare». Titoli della scheda: «Nuovo prodotto · Dispensa · Risparmio Casa», «Modifica prodotto · Dispensa · Risparmio Casa». Apostrofo tipografico ’ come nel resto dell'app.
- Le etichette e le regole dei campi restano quelle di oggi (Nome, Marca, Foto, Quantità per confezione, Unità, Prezzo (€), Negozio, Qualità o risparmio, Sezione, Come la conti, Extra; `readNumber`, `productBody`, errori sotto il campo uscendone).
- CLAUDE.md: spaziature a multipli di 4 px; ritorni con `BackLink`; pulsanti spenti raggiungibili con `focusableWhenDisabled` + `aria-disabled:opacity-50`; import solo dai wrapper `@rc/ui/components/<x>`; parti dell'interfaccia che non compaiono/spariscono secondo i dati.
- Gli e2e girano contro il build di produzione con l'API finta; nessun test tocca il DB di sviluppo.
- Commit con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. Ritorno alla tabella col fuoco sulla riga: la riga dev'essere anche **in vista** (lo scroll del router non deve riportarla fuori schermo) → test in Task 2 con `toBeInViewport()`.
2. Pagina aperta direttamente (ricaricata, link in un'altra scheda): «Salva» e «Annulla» devono portare a `/dispensa`, non uscire dal sito tornando indietro → test in Task 1.
3. Aperta dalla tabella, dopo «Salva» la pagina del prodotto non deve restare dietro nella cronologia (indietro non la riapre) → test in Task 1.
4. Niente conferma falsa: un prodotto con decimali (0,94) e foto, aperto e lasciato senza toccare nulla, esce senza chiedere → test in Task 3.
5. Indietro del browser con modifiche: la conferma compare, «Resta» lascia l'indirizzo e i valori scritti → test in Task 3.

---

### Task 1: La pagina al posto della finestra

**Files:**
- Create: `apps/web/src/features/dispensa/components/ProductForm.tsx` (da `ProductDialog.tsx`, che si cancella)
- Create: `apps/web/src/routes/dispensa/nuovo.tsx`, `apps/web/src/routes/dispensa/prodotto.$id.tsx`
- Modify: `apps/web/src/features/dispensa/lib/useDispensa.tsx` (`saveProduct`), `apps/web/src/features/dispensa/components/ProductTable.tsx` (nome come link, «Modifica» naviga, niente più finestra), `apps/web/src/routes/dispensa/index.tsx` («Nuovo prodotto» link)
- Test: `apps/web/e2e/dispensa-prodotti.spec.ts`, `apps/web/e2e/dispensa-foto.spec.ts`, `apps/web/e2e/dispensa-scorte.spec.ts` (portati sulla pagina), nuovo `apps/web/e2e/dispensa-pagina-prodotto.spec.ts`

**Interfaces:**
- Produces: `saveProduct(id, input, photo): Promise<{ result: SaveResult; id: string | null }>` (id del prodotto creato o modificato; `null` se `result === 'failed'`).
- Produces: `ProductForm({ product?: DispensaProduct; onDone: (outcome: { saved: DispensaProduct['id'] | null; label: string | null }) => void })` — `onDone` dopo «Salva» riuscito (`saved` = id, `label` = `productLabel` del salvato) o dopo «Annulla» (`saved: null`). La pagina decide dove andare.
- Produces: stato della cronologia `fromDispensa?: boolean` (augment di `HistoryState`), messo dai link/navigazioni della tabella verso le pagine del prodotto; `useLeaveProductPage()` in `features/dispensa/lib/useLeaveProductPage.ts` che restituisce `() => void`: se `fromDispensa` → `router.history.back({ ignoreBlocker: true })`, altrimenti `navigate({ to: '/dispensa', replace: true, ignoreBlocker: true })`.
- Produces: il link del nome nella riga porta `data-product-link={product.id}` (Task 2 lo cerca).

- [ ] **Step 1: Porta gli e2e esistenti sulla pagina (RED)**

In `dispensa-prodotti`, `dispensa-foto`, `dispensa-scorte`: `page.getByRole('button', { name: 'Nuovo prodotto' })` → `page.getByRole('link', { name: 'Nuovo prodotto' })`; `page.getByRole('dialog', { name: 'Nuovo prodotto' })` → `page.getByRole('region', { name: 'Nuovo prodotto' })`; `getByRole('dialog', { name: 'Modifica prodotto' })` → `getByRole('region', { name: '<titolo del prodotto>' })` (es. «Svelto Detergente piatti»); `await expect(dialog).toBeHidden()` → `await expect(page).toHaveURL(/\/dispensa$/)`; «la finestra resta aperta» → la pagina resta (`toHaveURL(/\/dispensa\/nuovo$/)`, valori conservati). Rinomina «se il salvataggio non va, la finestra resta aperta coi dati» in «… la pagina resta coi dati», «la finestra della voce sceglie…» in «la pagina della voce sceglie…», «una foto che non si riesce a disegnare non blocca la finestra» in «… la pagina». «Annulla e riapri: la foto scelta non c’è più» resta: Annulla torna alla tabella, si riapre dal link.

- [ ] **Step 2: Scrivi i nuovi test in `e2e/dispensa-pagina-prodotto.spec.ts` (RED)**

Usa `mockDispensaApi` con due prodotti (uno con `packageQty: 0.94`, `imageUrl`). Test:
- «il nome nella riga apre la pagina del prodotto»: clic sul link «Svelto Detergente piatti» nella riga → `toHaveURL(/\/dispensa\/prodotto\/<id>$/)`, `getByRole('heading', { level: 1, name: 'Svelto Detergente piatti' })`, le tre `heading` di livello 2 «Il prodotto», «Confezione e prezzo», «In dispensa», `toHaveTitle('Modifica prodotto · Dispensa · Risparmio Casa')`, `getByRole('link', { name: 'Torna alla Dispensa' })`.
- «Modifica nel menu apre la stessa pagina»: ⋯ → «Modifica» → stessa URL.
- «aperta direttamente, Salva e Annulla portano alla Dispensa»: `page.goto('/dispensa/prodotto/<id>')` → i campi hanno i valori del prodotto; «Salva» → `toHaveURL(/\/dispensa$/)`; di nuovo `goto` diretto, «Annulla» → `toHaveURL(/\/dispensa$/)`.
- «dopo Salva la pagina del prodotto non resta dietro nella cronologia»: `goto('/dispensa')`, link del nome, cambia Marca, «Salva» → `/dispensa`; `page.goBack()` → l'URL non contiene `/dispensa/prodotto/`.
- «un prodotto che non c’è»: `goto('/dispensa/prodotto/00000000-0000-4000-8000-00000000dead')` → testo «Questo prodotto non c’è più.» e link «Torna alla Dispensa».
- «Nuovo prodotto apre la pagina vuota»: link «Nuovo prodotto» → `/dispensa/nuovo`, h1 «Nuovo prodotto», `toHaveTitle('Nuovo prodotto · Dispensa · Risparmio Casa')`, spiegazione «Una riga del foglio: serve solo il nome, il resto quando lo sai.», «Salva» con `aria-disabled="true"`.

- [ ] **Step 3: Verifica che falliscano**

Run: `cd apps/web && bun run build > /tmp/claude-1000/s/368742847743/scratchpad/build.log 2>&1; bunx playwright test e2e/dispensa-prodotti.spec.ts e2e/dispensa-foto.spec.ts e2e/dispensa-scorte.spec.ts e2e/dispensa-pagina-prodotto.spec.ts --reporter=line > /tmp/claude-1000/s/368742847743/scratchpad/e2e.log 2>&1; tail -40 /tmp/claude-1000/s/368742847743/scratchpad/e2e.log`
Expected: FAIL — non c'è un link «Nuovo prodotto» né la pagina.

- [ ] **Step 4: `saveProduct` restituisce anche l'id**

In `useDispensa.tsx`, tipo e corpo come nelle Interfaces; nessun altro chiamante oltre al modulo.

- [ ] **Step 5: `ProductForm` e le due route**

`ProductForm`: lo stato e le regole di `ProductDialog` senza `Dialog`. Struttura: `<section aria-labelledby={titleId}>` con `BackLink to="/dispensa"` «Torna alla Dispensa», h1 (`productTitle(product)` o «Nuovo prodotto»), la spiegazione; tre `Card` con h2 (campi come in Global Constraints, nell'ordine della spec); da `lg` griglia a due colonne (sinistra «Il prodotto», destra gli altri due impilati), sotto una colonna; barra `sticky bottom-0` (sfondo della pagina, bordo in alto) col messaggio di errore sopra e «Annulla» / «Salva». Il titolo arriva dalla pagina (prop `product`) così cambia solo dopo il salvataggio. Le route: `head` coi titoli della scheda; `prodotto.$id.tsx` legge `useDispensa()` → `loading` «Caricamento…», `!loaded` il messaggio della tabella («I prodotti non si sono letti: ricarica la pagina per riprovare.»), prodotto assente «Questo prodotto non c’è più.» col `BackLink`; il prodotto visto la prima volta si tiene in un ref, così una rilettura che lo perde non smonta il modulo; `<ProductForm key={id} …>`. Entrambe chiamano `useLeaveProductPage()` in `onDone`.

- [ ] **Step 6: Tabella e «Nuovo prodotto»**

`Title` in `ProductTable`: marca + nome dentro un `Link` (`to="/dispensa/prodotto/$id"`, `state: { fromDispensa: true }`, `data-product-link`, colore del testo, sottolineato al passaggio, anello del fuoco come `BackLink`); `TiServe` fuori dal link. «Modifica» → `navigate` con lo stesso `state`. Via `editing` e `ProductDialog`. In `index.tsx` «Nuovo prodotto» = `Button render={<Link to="/dispensa/nuovo" state={{ fromDispensa: true }} />} nativeButton={false}`; il ref diventa `HTMLAnchorElement` anche nel prop `newButton` di `ProductTable`. L'augment di `HistoryState` sta in `useLeaveProductPage.ts` (modulo `@tanstack/history`, o quello che il typecheck accetta).

- [ ] **Step 7: Verifica che passino**

Run: stesso comando dello Step 3, più `cd apps/web && bunx tsc --noEmit && cd ../.. && bunx biome check --write apps/web/src apps/web/e2e`
Expected: tutti PASS, tsc pulito, biome senza errori.

- [ ] **Step 8: Commit**

```bash
git add -A apps/web && git commit -m "feat(dispensa): la pagina del prodotto al posto della finestra"
```

---

### Task 2: Il ritorno alla tabella

**Files:**
- Modify: `apps/web/src/features/dispensa/lib/useDispensa.tsx` (fuoco al ritorno), `apps/web/src/routes/dispensa/index.tsx`, le due route del prodotto
- Test: `apps/web/e2e/dispensa-pagina-prodotto.spec.ts`

**Interfaces:**
- Consumes: `ProductForm.onDone`, `useLeaveProductPage`, `data-product-link` (Task 1).
- Produces: nel contesto `returnFocus: { current: string | 'new' | null }` (id del prodotto o `'new'` per «Nuovo prodotto»), scritto dalle pagine prima di uscire e consumato (rimesso a `null`) dalla tabella.

- [ ] **Step 1: Test (RED)**
- «dopo Salva il fuoco torna sul prodotto, in vista, con l’avviso»: con abbastanza prodotti da far scorrere (es. 30 in `mockDispensaApi`), apri l'ultimo dal link, cambia Marca in «Nuova», «Salva» → `getByText('Salvato «Nuova <nome> · …».')` (testo esatto da `productLabel`), il link `[data-product-link="<id>"]` `toBeFocused()` e `toBeInViewport()`.
- «un prodotto nuovo: Aggiunto e fuoco sulla sua riga»: «Nuovo prodotto», Nome «Sale grosso», «Salva» → avviso «Aggiunto «Sale grosso».», il link del nuovo prodotto (`data-product-link` con l'id del mock) a fuoco.
- «Annulla torna col fuoco sul prodotto, o su Nuovo prodotto»: da un prodotto → Annulla → il suo link a fuoco, nessun avviso; da «Nuovo prodotto» → Annulla → il link «Nuovo prodotto» a fuoco.
- «aperta direttamente, dopo Salva il fuoco va sul prodotto»: `goto('/dispensa/prodotto/<id>')`, «Salva» → link a fuoco e in vista.

- [ ] **Step 2: Verifica che falliscano**

Run: build + `bunx playwright test e2e/dispensa-pagina-prodotto.spec.ts --reporter=line` (log nel blocco appunti)
Expected: FAIL sul fuoco e sull'avviso.

- [ ] **Step 3: Implementa**

Le pagine in `onDone`: `returnFocus.current = saved ?? (product?.id ?? 'new')`; se salvato `toast(product ? \`Salvato «${label}».\` : \`Aggiunto «${label}».\`)`; poi `useLeaveProductPage()`. In `index.tsx`, un effetto quando la tabella è pronta (`!loading && loaded`): prende `returnFocus.current`, lo azzera, e dopo il frame successivo (dopo lo scroll del router) mette il fuoco su `'new'` → `newButton`, altrimenti su `[data-product-link="<id>"]`, portandolo in vista (`scrollIntoView({ block: 'center' })`).

- [ ] **Step 4: Verifica che passino**

Run: build + i quattro file e2e della Dispensa (comando del Task 1, Step 3), poi `bunx tsc --noEmit` e biome.
Expected: tutti PASS.

- [ ] **Step 5: Commit**

```bash
git add -A apps/web && git commit -m "feat(dispensa): tornando alla tabella il fuoco va sul prodotto"
```

---

### Task 3: Uscire senza salvare, e il CLAUDE.md

**Files:**
- Modify: `apps/web/src/features/dispensa/components/ProductForm.tsx`, `CLAUDE.md` (sezione Dispensa)
- Test: `apps/web/e2e/dispensa-pagina-prodotto.spec.ts`

**Interfaces:**
- Consumes: `useLeaveProductPage` (le sue navigazioni hanno `ignoreBlocker: true`).

- [ ] **Step 1: Test (RED)**
- «con modifiche, Torna alla Dispensa chiede»: apri un prodotto, cambia Marca, clic «Torna alla Dispensa» → `getByRole('alertdialog', { name: 'Uscire senza salvare?' })` con «Le modifiche a questo prodotto si perdono.»; «Resta» → URL della pagina, Marca col valore scritto; di nuovo «Torna alla Dispensa» → «Esci senza salvare» → `/dispensa`, `mock.patches` vuoto.
- «indietro del browser con modifiche chiede, e Resta lascia tutto com’era»: dalla tabella al prodotto, cambia Extra, `page.goBack()` → la conferma; «Resta» → URL della pagina e Extra col valore scritto.
- «senza modifiche si esce senza chiedere»: il prodotto con 0,94 e foto, apri e «Torna alla Dispensa» → `/dispensa`, nessun `alertdialog`.
- «Salva e Annulla non chiedono»: con una modifica, «Salva» → `/dispensa` senza `alertdialog`; con una modifica, «Annulla» → `/dispensa` senza `alertdialog`.
- «anche cambiare solo la foto conta come modifica»: scegli una foto (helper di `dispensa-foto.spec.ts`), «Torna alla Dispensa» → la conferma.
- «ricaricando con modifiche avvisa il browser»: cambia Marca, `page.once('dialog', d => …)` atteso con `d.type() === 'beforeunload'` e `d.dismiss()`, `page.close({ runBeforeUnload: true })`.

- [ ] **Step 2: Verifica che falliscano**

Run: build + `bunx playwright test e2e/dispensa-pagina-prodotto.spec.ts --reporter=line`
Expected: FAIL — nessun `alertdialog`.

- [ ] **Step 3: Implementa**

In `ProductForm`: `dirty` = un campo diverso dal valore con cui il modulo è partito, oppure `photoChange(photo, !!product?.imageUrl) !== undefined`, oppure una foto in lettura. `useBlocker({ shouldBlockFn: () => dirty, enableBeforeUnload: () => dirty, withResolver: true })` (leggere `dirty` da un ref, così vale quello di adesso); `AlertDialog` aperto con `status === 'blocked'`: «Resta» → `reset`, «Esci senza salvare» (variante normale, non rossa: non cancella dati salvati) → `proceed`.

- [ ] **Step 4: Verifica che passino**

Run: build + i quattro file e2e della Dispensa, `bunx tsc --noEmit`, biome.
Expected: tutti PASS.

- [ ] **Step 5: CLAUDE.md**

Sezione Dispensa: la frase su `ProductDialog` («La finestra del prodotto (`ProductDialog`): …») diventa la pagina del prodotto (`ProductForm`, `/dispensa/nuovo`, `/dispensa/prodotto/$id`, tre riquadri, barra in fondo, ritorno indietro o sostituendo, fuoco e avviso, conferma con modifiche non salvate); la riga della tabella cita il nome come link; nella Foto «nella finestra «Nuovo prodotto» / «Modifica prodotto»» → «nella pagina del prodotto»; gli e2e citano `e2e/dispensa-pagina-prodotto.spec.ts`.

- [ ] **Step 6: Controllo completo e commit**

Run: `bun run check > /tmp/claude-1000/s/368742847743/scratchpad/check.log 2>&1; tail -15 /tmp/claude-1000/s/368742847743/scratchpad/check.log`
Expected: tutti i task di turbo riusciti.

```bash
git add -A CLAUDE.md apps/web && git commit -m "feat(dispensa): conferma prima di uscire con modifiche non salvate"
```
