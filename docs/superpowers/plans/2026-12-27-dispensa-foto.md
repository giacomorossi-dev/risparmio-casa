# Foto dei prodotti della Dispensa — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** ogni prodotto della Dispensa può avere una foto, caricata a mano (scelta o trascinata) nella finestra «Nuovo prodotto» / «Modifica prodotto» e mostrata sulla scheda.

**Architecture:**
- La foto si rimpicciolisce nel browser (canvas, lato lungo ≤ 800 px, WebP) e va al server in un `PUT` coi byte grezzi.
- Il server la tiene in una tabella sua (`dispensa_product_images`, bytea) e la restituisce da `GET`, con cache lunga.
- Il prodotto porta solo l'indirizzo con la versione (`imageUrl`): l'elenco dei prodotti non legge mai i byte.
- `react-dropzone` dà solo la logica del trascinamento e della scelta; l'aspetto è fatto coi componenti di `@rc/ui`.

**Tech Stack:** Postgres + drizzle-orm 0.45 (bytea via `customType`), Hono + `@hono/zod-openapi` (`hono/body-limit`), React 19 + `react-dropzone` ^20.2.3, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-27-dispensa-foto-design.md`

## Global Constraints

- **Sintassi in `services/api`**: in `services/api` e `packages/db` solo TypeScript cancellabile (niente `enum`, `namespace`, parameter properties): l'API gira con Node senza compilare.
- **Componenti**:
  - le app importano dai wrapper `@rc/ui/components/<x>`, mai da `components/ui/<x>`;
  - polimorfismo con `render`, non `asChild`;
  - avvisi con `toast` da `@rc/ui/components/sonner`.
- **Spaziature**: a multipli di 4 px (`gap-2`, `p-4`; niente `gap-1.5`).
- **Le parti non spariscono secondo i dati**: senza foto la scheda ha il segnaposto, la finestra ha l'area tratteggiata.
- **Pulsante spento che tiene il fuoco**: `focusableWhenDisabled` + `className="aria-disabled:opacity-50"`.
- **Testi esatti**:
  - «Foto», «Trascina qui una foto», «Scegli una foto», «Cambia foto», «Togli foto»;
  - errori: «Questo file non è un'immagine.», «Non riesco a leggere questa immagine.»;
  - avviso: «Prodotto salvato, ma la foto non è stata caricata.».
- **Limiti della foto**:
  - lato lungo ≤ 800 px; WebP qualità 0.85 (o il tipo che il browser restituisce);
  - tipi accettati dal server `image/webp`, `image/jpeg`, `image/png`; al più 1 MB (1 048 576 byte).
- **DB vero di sviluppo** (`risparmiocasa`, dati veri):
  - `bun run db:backup` prima di applicargli la migrazione;
  - nessun dato di prova dentro;
  - schermate dal server di sviluppo solo in lettura.
- **Test col DB**: solo sul DB di test, con `describeWithTestDb` e `testDb()` di `services/api/src/test/db.ts`.
- **`exactOptionalPropertyTypes` attivo**: un campo opzionale assegnabile a `undefined` è `?: T | undefined`.

## Review Focus

1. **Elenco dei prodotti**: con molte foto deve restare leggero. `loadProducts` non deve mai leggere la colonna `data`, solo `product_id` e `updated_at`.
2. **Foto che non si carica sulla scheda** (404, API su un altro host, file rovinato): si vede il segnaposto, non l'icona dell'immagine rotta. → e2e «se la foto non si carica, la scheda mostra il segnaposto» (Task 3).
3. **Foto grande dal telefono** (12 MP, 5 MB, girata nei dati EXIF): arriva al server sotto 1 MB e dritta (`imageOrientation: 'from-image'`). → e2e «una foto grande arriva rimpicciolita» (Task 3: 1600×1200 → `image/webp` più piccola dell'originale), più la misura in unit (Task 2).
4. **Salva premuto mentre la foto si sta ancora leggendo**: la foto non si perde. Salva è spento finché la lettura non finisce. → e2e «Salva aspetta la foto» (Task 3).
5. **Anteprime**: gli URL creati con `URL.createObjectURL` si liberano (`revokeObjectURL`) quando si cambia foto e quando la finestra si chiude; Annulla e riapri non mostra la foto scelta prima. → e2e «Annulla e riapri: la foto scelta non c'è più» (Task 3).

---

### Task 1: La foto nel DB e nell'API

**Files:**
- Modify: `packages/db/src/schema.ts:64-85` (togli `imageUrl` da `dispensaProducts`; tabella nuova `dispensaProductImages` dopo `dispensaProducts`)
- Create: `packages/db/src/migrations/0015_dispensa_foto.sql` (+ `meta/`) generati da drizzle-kit
- Create: `services/api/src/modules/dispensa/photo.ts`
- Modify: `services/api/src/modules/dispensa/router.ts` (`loadProducts`, creazione senza `imageUrl`, `photoRoutes(router)`)
- Modify: `services/api/src/modules/dispensa/schemas.ts` (togli `imageUrl` da `ProductInput`; `toProduct` con `imageUpdatedAt`)
- Modify: `services/api/openapi.json`, `packages/api-client/src/schema.gen.ts` (rigenerati)
- Test: `services/api/src/modules/dispensa/router.foto.test.ts`

**Interfaces:**
- Produces:
  - `dispensaProductImages` (`@rc/db`): `productId` uuid, chiave primaria, riferimento a `dispensaProducts.id` con cancellazione a cascata; `userId` uuid not null, riferimento a `users.id` con cancellazione a cascata; `contentType` text not null; `data` bytea not null (`customType<{ data: Buffer; driverData: Buffer }>`, `dataType() { return 'bytea' }`); `updatedAt` timestamptz not null, default now.
  - In `photo.ts`:
    - `PHOTO_TYPES = ['image/webp', 'image/jpeg', 'image/png'] as const`;
    - `MAX_PHOTO_BYTES = 1_048_576`;
    - `photoUrl(productId: string, updatedAt: Date): string` → `/api/dispensa/products/${productId}/image?v=${updatedAt.getTime()}`;
    - `photoRoutes(router: OpenAPIHono<UserContext>): void`, registrata in `dispensaRouter()` come `stockInRoutes`.
  - `toProduct(row, opts)`: `opts` riceve anche `imageUpdatedAt: Date | null`. `imageUrl` = `photoUrl(...)` oppure `null`.
  - Rotte:
    - `PUT /products/{id}/image`: corpo = byte, `Content-Type` uno di `PHOTO_TYPES` (parametri dopo `;` ignorati). Risponde 204.
      - Errori: 404 «Prodotto non trovato»; 415 «La foto dev'essere WebP, JPEG o PNG»; 413 «La foto è troppo grande (al più 1 MB)» (con `bodyLimit`); 400 «La foto è vuota»; 403 «Richiesta da un altro sito» se `sec-fetch-site: cross-site`.
      - Sostituisce la foto di prima (upsert) e aggiorna `updatedAt`.
    - `DELETE /products/{id}/image`: risponde 204, anche se la foto non c'era. Errori: 404 se il prodotto non è dell'utente; 403 come sopra.
    - `GET /products/{id}/image`: risponde 200 coi byte. Intestazioni: `Content-Type` salvato, `Cache-Control: private, max-age=31536000, immutable`, `X-Content-Type-Options: nosniff`. Errori: 404 «Foto non trovata» (anche per un prodotto d'altri).
  - In OpenAPI la rotta `PUT` dichiara il corpo per i tre tipi (`{ type: 'string', format: 'binary' }`).

- [ ] **Step 1: Write the failing test** `router.foto.test.ts`. Usa lo stesso schema di `router.test.ts`: app con utente dall'header `x-test-user`, `alice` e `bob`, prodotti creati con `POST /products`. Corpo dei `PUT` = `new Uint8Array([...])` con l'intestazione `content-type` adatta.

```ts
describeWithTestDb('dispensa: foto del prodotto', () => {
  it('PUT e poi GET restituisce gli stessi byte col loro tipo e una cache lunga', async () => {
    // PUT image/webp [1,2,3,4] → 204; GET → 200, content-type image/webp, byte [1,2,3,4],
    // cache-control contiene 'immutable', x-content-type-options = 'nosniff'
  });
  it('il prodotto porta l’indirizzo della foto, che cambia a ogni foto nuova', async () => {
    // senza foto: imageUrl === null
    // dopo PUT: imageUrl corrisponde a /^\/api\/dispensa\/products\/<id>\/image\?v=\d+$/
    // aspetta 5 ms, secondo PUT [9,9] → imageUrl diverso; GET → [9,9]
  });
  it('DELETE toglie la foto', async () => {
    // DELETE → 204; GET → 404; imageUrl === null; un secondo DELETE → 204
  });
  it('rifiuta un tipo sbagliato, una foto vuota o troppo grande', async () => {
    // text/plain → 415; corpo vuoto image/png → 400; 1_048_577 byte image/jpeg → 413
  });
  it('la foto del prodotto di un altro non si vede né si cambia', async () => {
    // bob su prodotto di alice: PUT 404, DELETE 404, GET 404; la foto di alice resta
  });
  it('cancellando il prodotto si cancella la foto', async () => {
    // DELETE /products/:id → nessuna riga in dispensaProductImages per quel productId
  });
  it('una scrittura da un altro sito è rifiutata', async () => {
    // PUT con sec-fetch-site: cross-site → 403
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd services/api && bunx vitest run src/modules/dispensa/router.foto.test.ts`
Expected: FAIL (le rotte `/image` rispondono 404, `dispensaProductImages` non esiste).

- [ ] **Step 3: Schema e migrazione.**
  - In `schema.ts`: tabella `dispensaProductImages` (`'dispensa_product_images'`) come da Interfaces; togli `imageUrl` da `dispensaProducts`.
  - Genera: `cd packages/db && bun --env-file=../../.env run db:generate --name dispensa_foto`.
  - Controlla che il file SQL contenga solo `CREATE TABLE "dispensa_product_images"` (con le due FK) e `ALTER TABLE "dispensa_products" DROP COLUMN "image_url"`.
  - Applica al DB di test: `bun run db:test`.

- [ ] **Step 4: Implementa `photo.ts` e collega `router.ts` / `schemas.ts` come da Interfaces.**
  - `loadProducts` legge le foto con una query a parte, in `Promise.all` con le altre: `select({ productId, updatedAt }).from(dispensaProductImages).where(inArray(productId, ids))`, mai `data`.
  - La creazione del prodotto non scrive più `imageUrl`.
  - Il limite di grandezza usa `bodyLimit({ maxSize: MAX_PHOTO_BYTES, onError })` di `hono/body-limit`, solo sulla rotta `PUT`.
  - Il corpo si legge con `c.req.arrayBuffer()`.

- [ ] **Step 5: Run test to verify it passes**

Run: `cd services/api && bunx vitest run src/modules/dispensa`
Expected: PASS, compresi `router.test.ts`, `router.scorte.test.ts`, `router.stockin.test.ts`.

- [ ] **Step 6: Rigenera OpenAPI e client; applica la migrazione al DB di sviluppo.**

Run:
- `cd services/api && bun run build && cd ../../packages/api-client && bun run generate && cd ../.. && bunx tsc --noEmit -p services/api`
- `bun run db:backup && (cd packages/db && bun --env-file=../../.env run db:migrate)`

Expected:
- `schema.gen.ts` ha `/api/dispensa/products/{id}/image`, e `DispensaProductInput` non ha più `imageUrl`;
- tsc senza errori;
- il backup è salvato in `backups/`;
- la migrazione è applicata;
- `curl -s localhost:4101/api/dispensa/products` risponde `[...]` con `imageUrl` per ogni voce.

- [ ] **Step 7: Commit**

```bash
git add packages/db services/api packages/api-client docs/superpowers
git commit -m "feat(dispensa): foto dei prodotti nel DB e nell'API"
```

---

### Task 2: Rimpicciolire la foto e salvarla col prodotto (logica del web)

**Files:**
- Modify: `apps/web/package.json`, `bun.lock` (`react-dropzone`)
- Create: `apps/web/src/features/dispensa/lib/photo.ts`
- Modify: `apps/web/src/features/dispensa/lib/useDispensa.tsx` (togli `createProduct`, aggiungi `saveProduct`)
- Test: `apps/web/src/features/dispensa/lib/photo.test.ts`

**Interfaces:**
- Consumes: le rotte del Task 1 e `DispensaProductInput` senza `imageUrl`.
- Produces (`lib/photo.ts`):
  - `MAX_SIDE = 800`.
  - `fitWithin(width: number, height: number, max?: number): { width: number; height: number }`: mantiene le proporzioni, arrotonda, non ingrandisce mai, minimo 1.
  - `type PhotoDraft = { kind: 'saved'; src: string } | { kind: 'new'; blob: Blob; src: string } | { kind: 'none' }`.
  - `initialDraft(src: string | null): PhotoDraft`.
  - `photoChange(draft: PhotoDraft, hadPhoto: boolean): Blob | null | undefined`: `Blob` = da mandare, `null` = da togliere, `undefined` = niente da fare.
  - `productPhotoSrc(imageUrl: string | null): string | null` → `apiBaseUrl + imageUrl` (da `lib/api.ts`).
  - `shrinkPhoto(file: Blob): Promise<Blob | null>`: `createImageBitmap(file, { imageOrientation: 'from-image' })`, poi canvas `fitWithin`, poi `toBlob('image/webp', 0.85)`. Restituisce `null` se il file non si legge. Solo browser, coperta dagli e2e del Task 3.
- Produces (`useDispensa`):
  - `type SaveResult = 'saved' | 'photo-failed' | 'failed'`.
  - `saveProduct(id: string | undefined, input: ProductInput, photo: Blob | null | undefined): Promise<SaveResult>`:
    - crea (`POST`, prende l'`id` dalla risposta) o modifica (`PATCH`);
    - se fallisce: `setError` e restituisce `'failed'`;
    - poi `PUT` (`fetch`, corpo `photo`, `content-type: photo.type`) o `DELETE` su `${apiBaseUrl}/api/dispensa/products/${id}/image`, se `photo !== undefined`;
    - una sola rilettura alla fine.
  - `createProduct` sparisce: l'unico che lo usava è `ProductDialog`. `updateProduct` resta.

- [ ] **Step 1: Write the failing test** `photo.test.ts`

```ts
describe('fitWithin', () => {
  it('rimpicciolisce il lato lungo a 800 tenendo le proporzioni', () => {
    expect(fitWithin(1600, 1200)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(1200, 1600)).toEqual({ width: 600, height: 800 });
    expect(fitWithin(4032, 3024)).toEqual({ width: 800, height: 600 });
  });
  it('non ingrandisce le foto piccole', () => {
    expect(fitWithin(640, 480)).toEqual({ width: 640, height: 480 });
  });
  it('arrotonda e non scende sotto 1', () => {
    expect(fitWithin(1000, 333)).toEqual({ width: 800, height: 266 });
    expect(fitWithin(8000, 2)).toEqual({ width: 800, height: 1 });
  });
});
describe('photoChange', () => {
  const blob = new Blob(['x'], { type: 'image/webp' });
  it('una foto nuova si manda, sia che ci fosse sia che no', () => {
    expect(photoChange({ kind: 'new', blob, src: 'blob:1' }, false)).toBe(blob);
    expect(photoChange({ kind: 'new', blob, src: 'blob:1' }, true)).toBe(blob);
  });
  it('togliere una foto che c’era la cancella', () => {
    expect(photoChange({ kind: 'none' }, true)).toBeNull();
  });
  it('niente da fare se non è cambiata', () => {
    expect(photoChange({ kind: 'saved', src: '/x' }, true)).toBeUndefined();
    expect(photoChange({ kind: 'none' }, false)).toBeUndefined();
  });
});
describe('initialDraft', () => {
  it('parte dalla foto salvata o da nessuna', () => {
    expect(initialDraft('/x')).toEqual({ kind: 'saved', src: '/x' });
    expect(initialDraft(null)).toEqual({ kind: 'none' });
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd apps/web && bunx vitest run src/features/dispensa/lib/photo.test.ts`
Expected: FAIL (modulo `./photo.ts` non trovato).

- [ ] **Step 3: Installa `react-dropzone`** (`cd apps/web && bun add react-dropzone@^20.2.3`). Implementa `lib/photo.ts` e `saveProduct` come da Interfaces.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd apps/web && bunx vitest run src/features/dispensa && bunx tsc --noEmit`
Expected: PASS. tsc segnala solo `ProductDialog` che usa ancora `createProduct`: aggiornalo subito a `saveProduct(product?.id, body, undefined)`, così il ramo resta verde. La foto arriva nel Task 3.

- [ ] **Step 5: Commit**

```bash
git add apps/web/package.json bun.lock apps/web/src/features/dispensa
git commit -m "feat(dispensa): rimpicciolire la foto e salvarla col prodotto"
```

---

### Task 3: La foto nella finestra del prodotto e sulla scheda

**Files:**
- Create: `apps/web/src/features/dispensa/components/PhotoField.tsx`
- Create: `apps/web/src/features/dispensa/components/ProductPhoto.tsx`
- Modify: `apps/web/src/features/dispensa/components/ProductDialog.tsx` (campo «Foto» sotto «Nome», bozza, `saveProduct`, avviso)
- Modify: `apps/web/src/features/dispensa/components/ProductCard.tsx:57-67` (`ProductPhoto` a sinistra del nome, `flex items-start gap-4`)
- Modify: `apps/web/e2e/dispensa-mock.ts` (foto)
- Modify: `CLAUDE.md` (sezione Dispensa: una riga sulla foto)
- Test: `apps/web/e2e/dispensa-foto.spec.ts`

**Interfaces:**
- Consumes: `PhotoDraft`, `initialDraft`, `photoChange`, `productPhotoSrc`, `shrinkPhoto`, `saveProduct`, `SaveResult` dal Task 2.
- Produces:
  - `ProductPhoto({ src }: { src: string | null })`:
    - un quadrato `size-16 shrink-0 overflow-hidden rounded-xl`, con `data-testid="product-photo"`;
    - con `src`: `<img alt="" className="size-full object-cover" loading="lazy">`. Su `onError` passa al segnaposto;
    - segnaposto: `bg-app-soft text-app-soft-foreground`, icona `Package` di lucide (`size-7`, `aria-hidden`).
  - `PhotoField({ draft, onChange, onReading }: { draft: PhotoDraft; onChange: (d: PhotoDraft) => void; onReading: (reading: boolean) => void })`:
    - `useDropzone({ accept: { 'image/*': [] }, multiple: false, noClick: true, noKeyboard: true, onDrop })`;
    - gruppo con nome «Foto» (`role="group"` + `aria-labelledby`), area tratteggiata `rounded-2xl border-2 border-dashed p-4`, evidenziata con `isDragActive` (`border-primary bg-accent`);
    - `none`: «Trascina qui una foto» + pulsante outline «Scegli una foto» (`open()`, icona `ImagePlus`);
    - `saved` / `new`: anteprima `size-24 rounded-xl object-cover` (`alt="Anteprima della foto"`) + «Cambia foto» (`open()`) e «Togli foto» (ghost). Trascinare sull'area sostituisce la foto anche qui;
    - un file scartato da `accept`: «Questo file non è un'immagine.»; `shrinkPhoto` → `null`: «Non riesco a leggere questa immagine.». Il messaggio sta in un `<p role="alert">` sotto l'area e sparisce alla scelta dopo;
    - gli URL `blob:` delle anteprime `new` si liberano quando si sostituiscono o si tolgono, e quando il campo si smonta.
  - `ProductDialog`:
    - `Salva` / `Aggiungi` spento mentre la foto si legge (`focusableWhenDisabled`);
    - salvando chiama `saveProduct(product?.id, body, photoChange(draft, !!product?.imageUrl))`;
    - su `'photo-failed'` mostra `toast.error('Prodotto salvato, ma la foto non è stata caricata.')`.
  - Mock (`mockDispensaApi`):
    - `state.photos: { id: string; method: 'PUT' | 'DELETE'; type?: string; size?: number }[]`;
    - `PUT` imposta `found.imageUrl = '/api/dispensa/products/<id>/image?v=<n>'`, `DELETE` lo mette a `null`;
    - `GET .../image` risponde un PNG 1×1;
    - opzioni `failPhotos?: boolean` (`PUT`/`DELETE` → 500) e `brokenPhotoFiles?: boolean` (`GET` immagine → 404);
    - il corpo si legge come JSON solo con `content-type: application/json`.

- [ ] **Step 1: Write the failing tests** `dispensa-foto.spec.ts`.
  - Per i file usa `setInputFiles` sull'`input[type=file]` del dialogo, con `{ name, mimeType, buffer }`:
    - un PNG vero fatto nel browser (`page.evaluate`: canvas 1600×1200 → `toDataURL` → `Buffer.from(base64)`);
    - un `text/plain`;
    - un `.png` con byte a caso.
  - Per trascinare: un `DataTransfer` con un `File`, creato con `page.evaluateHandle`, poi `dispatchEvent('dragenter')` e `dispatchEvent('drop')` sull'area.

```ts
test('nuovo prodotto con una foto scelta: arriva rimpicciolita e si vede sulla scheda', ...)
  // 1600×1200 PNG → state.photos[0]: method PUT, type 'image/webp', size < buffer.length;
  // la scheda «Caffè» ha product-photo con img[src*="/image?v="]
test('nuovo prodotto con una foto trascinata', ...)
  // drop sull'area → anteprima «Anteprima della foto» visibile; Aggiungi → un PUT
test('in modifica: aggiungere la foto a un prodotto che non l’aveva', ...)
  // mock { name: 'Latte' } → Modifica → Scegli una foto → Salva → un PATCH e un PUT su quell'id
test('in modifica: la foto salvata è nell’anteprima e si cambia', ...)
  // mock { name: 'Latte', imageUrl: '/api/dispensa/products/<id>/image?v=1' } → anteprima visibile;
  // Cambia foto → nuovo file → Salva → PUT
test('in modifica: togliere la foto', ...)
  // Togli foto → l'area mostra «Trascina qui una foto» → Salva → DELETE; la scheda mostra il segnaposto
test('in modifica senza toccare la foto: nessuna richiesta per la foto', ...)
  // cambia solo il nome → Salva → un PATCH, state.photos vuoto
test('Annulla e riapri: la foto scelta non c’è più', ...)
  // scegli una foto → Annulla → nessuna richiesta → Modifica di nuovo → «Trascina qui una foto»
test('un file che non è un’immagine o non si legge dice perché', ...)
  // text/plain → «Questo file non è un'immagine.»; png rovinato → «Non riesco a leggere questa immagine.»
test('Salva aspetta la foto', ...)
  // scegli la foto 1600×1200 e premi subito Aggiungi → c'è comunque un PUT con type image/webp
test('se la foto non va, il prodotto resta salvato e un avviso lo dice', ...)
  // failPhotos → «Prodotto salvato, ma la foto non è stata caricata.»; il prodotto è in state.created
test('senza foto, o se la foto non si carica, la scheda mostra il segnaposto', ...)
  // { name: 'Sale' } → product-photo senza img; brokenPhotoFiles + imageUrl → dopo l'errore, senza img
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `cd apps/web && bun run build && bunx playwright test e2e/dispensa-foto.spec.ts --reporter=line`
Expected: FAIL (nessun campo «Foto», nessun `product-photo`).

- [ ] **Step 3: Implementa `ProductPhoto`, `PhotoField`, il dialogo, la scheda e il mock** come da Interfaces. In CLAUDE.md, sezione Dispensa, aggiungi una riga:
  - foto in `dispensa_product_images` (bytea), rimpicciolita nel browser (`lib/photo.ts`);
  - `react-dropzone` in `PhotoField`;
  - segnaposto `ProductPhoto`;
  - `saveProduct` salva prodotto e foto con una rilettura sola.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd apps/web && bun run build && bunx playwright test e2e/dispensa-foto.spec.ts e2e/dispensa-scorte.spec.ts e2e/volantini.spec.ts --reporter=line`
Expected: PASS. Le prove della Dispensa e la «Metti in dispensa» delle Offerte restano verdi.

- [ ] **Step 5: Giro delle schermate.** Spec temporanea, da cancellare prima del commit, con `mockDispensaApi`:
  - finestra con e senza foto, scheda con foto e segnaposto;
  - in chiaro e in scuro, a 1440 e a 390 px.

  Controlla: spaziature, niente scorrimento laterale, anteprima e area allineate, fuoco visibile su «Scegli una foto».

- [ ] **Step 6: Controllo completo**

Run: `bun run check > /tmp/claude-1000/s/368742847743/scratchpad/check.log 2>&1; echo $?`
Expected: `0`.

- [ ] **Step 7: Commit**

```bash
git add apps/web CLAUDE.md
git commit -m "feat(dispensa): la foto nella finestra del prodotto e sulla scheda"
```
