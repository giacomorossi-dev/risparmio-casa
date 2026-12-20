# Volantini con Qwen — piano di implementazione

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** i prodotti dei volantini si leggono dalle immagini delle pagine con Qwen3-VL 4B in locale (Ollama), una volta per volantino e su richiesta (Scansiona → Scarica → Cerca in locale), al posto del JSON-LD di dc.

**Architecture:** `packages/dc` impara tre cose: trovare i volantini di una località (`findFlyers`), leggere dalla pagina di dc il codice della pubblicazione e la scadenza, ed elencare le immagini delle pagine dal visualizzatore. Il nuovo pacchetto `packages/reader` (`@rc/reader`) riduce un'immagine, la manda a Ollama e ne legge le righe. L'API salva nel DB volantini, prodotti (con la pagina) e collegamenti località→volantini. Nel suo processo fa girare la coda di scaricamento, un volantino alla volta con lo stato nel DB, e risponde alla ricerca con una query locale. Il sito sostituisce la riga di copertine con il pannello dei volantini (stati, Scarica, Annulla, Riprova, Riprendi) e la ricerca in flusso con una richiesta JSON; ogni prodotto ha "pag. N". Ollama 0.40.4 e il modello stanno in `.ollama/`: li prepara `dev:bootstrap`, li avvia `bun run dev`.

**Tech Stack:** Bun 1.4.5 + turbo; Node 26 (API con `node --watch`, sintassi TS cancellabile); Hono + @hono/zod-openapi; Drizzle + pg (Postgres 18); sharp 0.35; Ollama 0.40.4 (`/api/chat`); TanStack Start; vitest; Playwright.

**Spec:** `docs/superpowers/specs/2026-12-12-volantini-qwen-design.md`. Leggila prima di ogni task: è l'autorità, il piano la argomenta.

## Global Constraints

- **Solo il modello**: nessun prodotto dal JSON-LD, in nessuna forma. Dalla pagina di dc si leggono solo `publicationId` e la scadenza del blocco `Article`.
- **Nessun test tocca** il dc vero, il visualizzatore (`api-viewer-zmags.shopfully.cloud`, `*.fastly.net`), le immagini o Ollama: tutto passa come dipendenza finta. Gli e2e simulano l'API nel browser (`apps/web/e2e/volantini-mock.ts`).
- I test col DB usano solo `risparmiocasa_test` (`describeWithTestDb`, `TEST_DATABASE_URL=postgres://rc:rc@localhost:5433/risparmiocasa_test`). Il DB di sviluppo ha dati veri: si tocca solo con `bun run db:migrate`, e prima si lancia `bun run db:backup`.
- `packages/dc` e `packages/reader` senza dipendenze da Hono o dal DB.
- `services/api` e i pacchetti che importa usano solo sintassi TypeScript cancellabile: niente `enum`, `namespace` o proprietà nei parametri del costruttore.
- TypeScript `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`. Biome: `bunx biome check --write <file toccati>`, nessun override nuovo.
- Valori fissi della spec:
  - modello `qwen3-vl:4b-instruct`;
  - immagine dentro 1024×1024, mai ingrandita, JPEG qualità 70;
  - `/api/chat` con `stream: false`, `keep_alive: "10m"`, `options: { temperature: 0, num_ctx: 4096, num_predict: 1200 }`;
  - livelli di risorse (`DOWNLOAD_LEVELS`): Basso = pausa pari alla durata della pagina, **12 GB** liberi richiesti, modello liberato a coda vuota; Medio (predefinito) = pausa metà, **8 GB**; Alto = nessuna pausa, **8 GB**;
  - Ollama sempre con `nice -n 10`;
  - pulizia **7 giorni** dopo la scadenza, oppure dopo l'ultima scansione se la scadenza manca;
  - `OLLAMA_URL` predefinito `http://127.0.0.1:11434`;
  - Ollama **0.40.4**.
- Scritture (`POST`, `PUT`) con `sec-fetch-site: cross-site` → 403. Lo fa già il middleware di `volantiniRouter` e le route nuove ci passano.
- I lavori in background partono solo da `services/api/src/dev.ts` (`startVolantiniJobs`), mai da `createApp()`; `VOLANTINI_JOBS=off` li spegne. Uno Scarica premuto dal proprietario funziona sempre.
- Testi dell'interfaccia in italiano, quelli della spec. Commenti nella lingua del file che tocchi: API in italiano, dc e web in inglese.
- Prima dei comandi: `source ~/.nvm/nvm.sh && nvm use` (Node 26). Ogni task finisce con i suoi test verdi e `bun run typecheck` verde.
- Commit con `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`. **Niente push** senza richiesta del proprietario. Il repo è pubblico: nessun dato personale nei file.

## Review Focus

1. **Annulla mentre una pagina è in lettura.**
   - La pagina in corso non si salva.
   - Il volantino resta "da scaricare": il giro della coda non lo porta a "errore" né a "scaricato".
   - Uno Scarica successivo riparte da quella pagina, senza doppioni.

   → Task 5, test "Annulla durante la lettura…".
2. **API chiusa a metà scaricamento.** Al riavvio il volantino torna in coda e riparte dalla prima pagina non letta; le pagine già salvate non si duplicano. → Task 5, test "riavvio…".
3. **Una categoria che dc non dà durante la scansione** non deve far sparire dall'elenco i volantini delle sue insegne: la scansione sostituisce i collegamenti solo per le categorie lette. → Task 1 (`readCategories`) e Task 4, test "una categoria non letta…".
4. **Ollama spento, modello mancante o modello chiuso per memoria a metà coda.**
   - Il volantino mostra un messaggio chiaro.
   - La coda si ferma e gli altri volantini restano in coda.
   - Riprendi e Riprova la fanno ripartire.
   - Un Annulla non va scambiato per Ollama spento.

   → Task 3, Task 5 ed e2e del Task 9.
5. **Nomi che iniziano con un numero** ("7UP 1,5 L | 1,29", "3 Mozzarelle | 2,49"). La regola di ottobre (`^[-*•\d.)\s]+`) mangia il numero, quindi qui si tolgono solo i segni di elenco (`-`, `*`, `•`, oppure `1.` e `1)` seguiti da spazio). → Task 3, test "un nome che inizia con un numero resta intero".

## File

| Dove | Cosa |
|---|---|
| `packages/dc/src/model/downloads.ts` | tipi condivisi (stati, coda, risposte); `placeKey`, `flyerPageUrl`, `romeDay`, `isPastExpiry` |
| `packages/dc/src/server/flyers.ts` | schede senza `sp`, `flyerIdOf`, `parseFlyerMeta`, `fetchFlyerMeta` |
| `packages/dc/src/server/scrape.ts` | `findFlyers` (la scansione) |
| `packages/dc/src/server/viewer.ts` | pagine e immagini dal visualizzatore |
| `packages/reader/` | `@rc/reader`: `parseLines`, `fitForModel`, `readPage` |
| `packages/db/src/schema.ts` + migrazioni 0004 e 0005 | tabelle nuove |
| `services/api/src/modules/volantini/flyer-store.ts` | scansione, elenco, ricerca, pulizia |
| `…/download-store.ts`, `…/download-queue.ts` | la coda |
| `…/router.ts`, `schemas.ts`, `deps.ts`, `jobs.ts` | route e collegamenti |
| `services/ollama/` | `@rc/ollama`: `setup.ts` (bootstrap) e `serve.ts` (`bun run dev`) |
| `apps/web/src/features/volantini/` | `FlyersPanel`, `useFlyers`, ricerca JSON, "pag. N" |

---

### Task 1: dc — schede, pagina del volantino, scansione

**Files:**
- Create: `packages/dc/src/model/downloads.ts`, `packages/dc/src/model/downloads.test.ts`
- Modify: `packages/dc/src/model/types.ts` (`Product.page?: number`), `packages/dc/src/model/shopping.ts` (`RowData.page?: number`), `packages/dc/src/model/index.ts`
- Modify: `packages/dc/src/server/flyers.ts`, `packages/dc/src/server/scrape.ts`, `packages/dc/src/server/nearby.ts` (usa `placeKey` del model), `packages/dc/src/server/index.ts`
- Test: `packages/dc/src/server/scrapers.test.ts`, `packages/dc/src/server/scrape.test.ts`

**Interfaces:**
- Produces (`@rc/dc/model`):

```ts
export type FlyerStatus = 'idle' | 'queued' | 'downloading' | 'downloaded' | 'error';
export interface SavedFlyer {
  id: string; url: string; retailerSlug: string | null; retailerName: string;
  title: string | null; imageUrl: string; validity: string | null;
  expiresOn: string | null; // "YYYY-MM-DD"
  distance: string | null; status: FlyerStatus; error: string | null;
  pagesRead: number; pagesTotal: number | null; expired: boolean;
}
export type QueueState =
  | { state: 'active' }
  | { state: 'paused'; availableGb: number; neededGb: number }
  | { state: 'stopped'; reason: string };
export type DownloadLevel = 'low' | 'medium' | 'high';
export interface LevelRules { label: string; rest: number; minFreeGb: number; unloadWhenIdle: boolean }
export const DOWNLOAD_LEVELS: Record<DownloadLevel, LevelRules>;
// low: { label: 'Basso', rest: 1, minFreeGb: 12, unloadWhenIdle: true }
// medium: { label: 'Medio', rest: 0.5, minFreeGb: 8, unloadWhenIdle: false }
// high: { label: 'Alto', rest: 0, minFreeGb: 8, unloadWhenIdle: false }
export const DEFAULT_LEVEL: DownloadLevel; // 'medium'
export interface PlaceFlyers { scannedAt: string | null; flyers: SavedFlyer[]; queue: QueueState; level: DownloadLevel }
export interface ScanResult extends PlaceFlyers { errors: string[] }
export interface SearchResult { flyers: Flyer[]; notDownloaded: number }
export const placeKey: (p: Pick<Place, 'lat' | 'lng'>) => string; // "44.063,12.565"
export function flyerPageUrl(url: string, page: number): string;
export function romeDay(now: Date): string; // "YYYY-MM-DD" in Europe/Rome
export const isPastExpiry: (expiresOn: string | null, now: Date) => boolean;
```
- Produces (`@rc/dc/server`):

```ts
export function flyerIdOf(url: string): string | null;
export interface FlyerMeta { publicationId: string | null; expiresOn: string | null }
export function parseFlyerMeta(html: string): FlyerMeta;
export function fetchFlyerMeta(url: string, signal?: AbortSignal): Promise<FlyerMeta>;
export type NearbyFlyers = (place: Place, category: Category) => Promise<Flyer[]>;
export interface FoundFlyers { flyers: Flyer[]; readCategories: string[]; errors: string[] }
export function findFlyers(place: Place, retailers: Flyer[], nearbyFlyers: NearbyFlyers): Promise<FoundFlyers>;
```
- `readCategories` contiene gli slug (`categorySlug`) delle categorie lette.
- `findFlyers` è il `matchingFlyers` di oggi senza generatore:
  - stesso confronto, per slug o per nome esatto;
  - per ogni categoria non letta, un errore `Categoria ${name} non letta: ${err}`.
- `scrapeFlyersStream` usa `findFlyers` finché non sparisce, nel Task 7.

- [ ] **Step 1: test**

`scrapers.test.ts`:
```ts
it("l'indirizzo di una scheda perde sp e tiene flyerId e flyerPage")
// una scheda (.flyersGrid__item > a.flyerCard__body href="/iper-e-super/lidl/volantino/x?flyerId=1771000&flyerPage=1&sp=5")
// → url === 'https://www.doveconviene.it/iper-e-super/lidl/volantino/x?flyerId=1771000&flyerPage=1'
it('flyerIdOf legge flyerId; senza, null') // '…?flyerId=1771000&flyerPage=1' → '1771000'; '…/x' → null
it('parseFlyerMeta legge codice della pubblicazione e scadenza')
// fixture('flyer.html') → { publicationId: 'it_it_938259', expiresOn: '2026-10-18' }
it('parseFlyerMeta: scadenza con ora → solo il giorno; pagina vuota → null e null')
// Article "expires": "2026-12-16T23:59:59+01:00" → '2026-12-16'; '<html></html>' → { publicationId: null, expiresOn: null }
```
`downloads.test.ts`:
```ts
it('placeKey: 3 decimali') // { lat: 44.06349, lng: 12.5651 } → '44.063,12.565'
it('flyerPageUrl cambia o aggiunge flyerPage')
// ('…?flyerId=1&flyerPage=1', 12) → '…?flyerId=1&flyerPage=12'; ('…?flyerId=1', 3) → '…?flyerId=1&flyerPage=3'
it("romeDay usa l'ora italiana") // new Date('2026-12-15T23:30:00Z') → '2026-12-16'
it('isPastExpiry: il giorno di scadenza vale ancora')
// ('2026-12-16', new Date('2026-12-16T22:59:00Z')) → false; ('2026-12-16', new Date('2026-12-16T23:00:00Z')) → true; (null, …) → false
it('DOWNLOAD_LEVELS come nella spec; predefinito medio') // i tre oggetti del commento qui sopra; DEFAULT_LEVEL === 'medium'
```
`scrape.test.ts`:
```ts
it('findFlyers: solo le insegne scelte, per slug o nome esatto')
// scelte { slug: 'lidl' } e { name: 'Conad' } senza slug; schede lidl, conad-city "Conad City", "Conad" → lidl e "Conad"
it('findFlyers: una categoria non letta è un errore e non entra in readCategories')
// nearbyFlyers rifiuta per la seconda categoria → errors ha 'Categoria … non letta: …'; readCategories ha solo la prima
```
- [ ] **Step 2:** `cd packages/dc && bunx vitest run src/server/scrapers.test.ts src/server/scrape.test.ts src/model/downloads.test.ts` → FAIL (funzioni mancanti).
- [ ] **Step 3:** implementa.
  - `parseFlyerCards` toglie solo `sp` (`searchParams.delete('sp')`).
  - `parseFlyerMeta`:
    - `publicationId` con `/"publicationId"\s*:\s*"([a-z]{2}_[a-z]{2}_\d+)"/`;
    - la scadenza dal blocco `Article`, come fa oggi `expiryOf`, tenendo solo `YYYY-MM-DD`.
  - `romeDay` con `Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome' })`.
  - `isPastExpiry` = `expiresOn !== null && expiresOn < romeDay(now)`.
  - `scrapeFlyersStream` chiama `findFlyers` e manda gli errori prima di `{ total }`, come oggi.
- [ ] **Step 4:** rilancia → PASS; `cd packages/dc && bunx vitest run` → PASS; `bun run typecheck` → ok.
- [ ] **Step 5: commit** `feat(dc): flyerId, codice pubblicazione, scadenza e scansione dei volantini`

### Task 2: dc — il visualizzatore: pagine e immagini

**Files:**
- Create: `packages/dc/src/server/viewer.ts`, `packages/dc/src/server/viewer.test.ts`
- Modify: `packages/dc/src/server/index.ts`

**Interfaces:**
```ts
export const VIEWER_API = 'https://api-viewer-zmags.shopfully.cloud/publication_pages';
export interface PageImage { page: number; imageUrl: string }
export type GetJson = (url: string, signal?: AbortSignal) => Promise<unknown>;
export function pickImage(descriptors: unknown): string | null;
export function listPages(publicationId: string, signal?: AbortSignal, getJson?: GetJson): Promise<PageImage[]>;
export function fetchImage(url: string, signal?: AbortSignal): Promise<Uint8Array>;
```
Forma delle risposte (verificata il 12/12 su `it_it_998283`):
- `GET ${VIEWER_API}/it_it/998283/1` → `{ publicationDescriptor: { numberOfPages: 70, pageDescriptors: [{ bundlePath: "shopfully-publication-api.global.ssl.fastly.net/publication_pages/it_it/998283/1", bundlePart: 1 }, …] } }`.
- `GET https://<bundlePath>?format=all` → un oggetto con chiavi `"1"`…`"10"` (più `publicationDescriptor`). Ogni chiave vale `{ pageNumber, pageRepresentationDescriptors: [{ type: "image", width, height, pageRepresentation: { resourcePath: "it-it-media-publications.shopfully.cloud/…/page_1_level_2_….jpeg" } }] }`.

Regole:
- **Gruppi e pagine:**
  - ogni `bundlePath` distinto si chiede una volta sola, nell'ordine;
  - le pagine sono i `pageNumber` distinti, in ordine crescente, qualunque sia `numberOfPages`.
- **`pickImage`:**
  - fra le immagini `type: 'image'` sceglie i JPEG (`.jpe?g`);
  - di questi prende il più piccolo con lato lungo ≥ 1024, altrimenti il più grande;
  - senza JPEG applica la stessa regola a tutte le immagini;
  - l'indirizzo è `https://` + `resourcePath`;
  - se non trova niente restituisce null e la pagina si salta.
- **`getJson` predefinito:** `fetchWithRetry` con `accept: application/json`; `HttpError` se `!ok`.
- **`publicationId` non valido:** se non è `<cc>_<cc>_<numero>`, `Error('Codice della pubblicazione non valido: …')`.
- **`fetchImage`:** `fetchWithRetry`; `HttpError` se `!ok`, altrimenti i byte del corpo.

- [ ] **Step 1: test** (`viewer.test.ts`, con un `getJson` finto che registra gli indirizzi):
```ts
it('un gruppo si chiede una volta sola; le pagine in ordine')
// 3 pageDescriptors: gruppo …/1 (parti 1 e 2) e gruppo …/2 (parte 11)
// → chiamate: descrittore, '…/1?format=all', '…/2?format=all' (3 in tutto); pagine [1, 2, 11]
it('pagine doppie contano una volta; vale il numero restituito, non numberOfPages')
// numberOfPages 70, i gruppi restituiscono 1, 2, 2 → [1, 2]
it('nessuna pagina restituita → []')
it('pickImage: il JPEG più piccolo che arriva a 1024')
// 128×217, 560×950, 1200×2036 in jpeg e webp → 'https://…1200….jpeg'
it('pickImage: solo JPEG piccoli → il più grande; solo WebP → stessa regola; niente → null')
it('codice della pubblicazione non valido → errore, nessuna richiesta')
```
- [ ] **Step 2:** `cd packages/dc && bunx vitest run src/server/viewer.test.ts` → FAIL.
- [ ] **Step 3:** implementa `viewer.ts` ed esporta da `server/index.ts`.
- [ ] **Step 4:** rilancia → PASS; `bun run typecheck` → ok.
- [ ] **Step 5: commit** `feat(dc): pagine e immagini dal visualizzatore di dc`

### Task 3: `@rc/reader` — immagine, Ollama, righe

**Files:**
- Create: `packages/reader/package.json`:
  - `"name": "@rc/reader"`, `"type": "module"`, `"exports": { ".": "./src/index.ts" }`;
  - `dependencies: { "sharp": "^0.35" }`;
  - script `typecheck` e `test` e devDependencies come in `packages/dc`.
- Create: `packages/reader/tsconfig.json`, come in `packages/dc`.
- Create: `packages/reader/src/lines.ts`, `src/image.ts`, `src/ollama.ts`, `src/index.ts`
- Test: `packages/reader/src/lines.test.ts`, `src/image.test.ts`, `src/ollama.test.ts`

**Interfaces:**
```ts
export interface ReadProduct { name: string; price: number | null }
export function parseLines(text: string): ReadProduct[];
export function fitForModel(image: Uint8Array): Promise<Uint8Array>;
export const OLLAMA_DEFAULT_URL = 'http://127.0.0.1:11434';
export const MODEL = 'qwen3-vl:4b-instruct';
export const PAGE_PROMPT: string;
export class OllamaUnavailable extends Error {}
export function readPage(
  jpeg: Uint8Array,
  opts: { url: string; signal?: AbortSignal | undefined; fetch?: typeof fetch },
): Promise<ReadProduct[]>;
/** Toglie il modello dalla memoria: POST ${url}/api/generate { model: MODEL, keep_alive: 0 }. Un errore si registra e basta. */
export function unloadModel(opts: { url: string; fetch?: typeof fetch }): Promise<void>;
```
`PAGE_PROMPT`, alla lettera, con le righe unite da `\n` e senza `\n` finale:
```
Questa è una pagina di un volantino di un supermercato italiano.
Elenca TUTTI i prodotti in offerta, uno per riga, in questo formato:
nome del prodotto con marca e formato | prezzo finale
Il prezzo finale è quello da pagare, il più grande ed evidenziato: non il prezzo barrato o "anziché".
Esempio:
AIA Polpettine di Suino 320 g | 3,99
Scrivi solo le righe dei prodotti, senza altro testo. Se la pagina non ha prodotti scrivi NESSUNO.
```
`parseLines`, riga per riga:
1. Una riga senza `|` si ignora.
2. `[nome, prezzo] = riga.split('|').map(trim)`.
3. Dal nome si tolgono in testa i segni di elenco con `/^(?:[-*•]\s*|\d+[.)]\s+)+/`, non le cifre del nome (Review Focus 5).
4. Il prezzo si cerca nel secondo pezzo:
   - prima `/(\d+)\s*[,.]\s*(\d{1,2})/` → `Number(`${a}.${b.padEnd(2, '0')}`)`;
   - altrimenti `/(\d+)/` → un intero;
   - altrimenti `null`.
5. Se il nome resta vuoto, la riga si ignora.

`readPage` manda `POST ${url}/api/chat` con questo corpo:
```ts
{
  model: MODEL,
  stream: false,
  keep_alive: '10m',
  options: { temperature: 0, num_ctx: 4096, num_predict: 1200 },
  messages: [{ role: 'user', content: PAGE_PROMPT, images: [/* jpeg in base64 */] }],
}
```
- **Risposta valida:** stato `ok` e `total_duration` numerico → `parseLines(message.content)`.
- **Errori**, tutti `OllamaUnavailable` con questi messaggi:
  - `fetch` che fallisce, non per annullamento: "Ollama non è avviato: lancia `bun run dev`";
  - `404` con `error` che contiene "not found": "Modello non trovato: lancia `bun run dev:bootstrap`";
  - un altro stato non ok, o una risposta senza `total_duration`: `Ollama si è fermato (memoria?): ${error ?? stato}`.
- **Annullamento:** con `signal` annullato si rilancia `signal.reason`, mai `OllamaUnavailable`.
- **Timeout:** nessuno, oltre al segnale.

`fitForModel`: `sharp(image).resize(1024, 1024, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 70 }).toBuffer()`.

- [ ] **Step 1: test**

`lines.test.ts`:
```ts
it('righe "nome | prezzo"; NESSUNO e righe senza | si ignorano')
// 'AIA Polpettine di Suino 320 g | 3,99\nNESSUNO\nEcco i prodotti:' → [{ name: 'AIA Polpettine di Suino 320 g', price: 3.99 }]
it('toglie i segni di elenco in testa') // '- A | 1,00', '• B | 1', '1. C | 2.5', '2) D | 3' → A 1, B 1, C 2.5, D 3
it('un nome che inizia con un numero resta intero')
// '7UP 1,5 L | 1,29' → { name: '7UP 1,5 L', price: 1.29 }; '3 Mozzarelle | 2,49' → '3 Mozzarelle'
it('prezzo: "3,9" → 3.9; "€ 2 al pezzo" → 2; "-" → null; nome vuoto → ignorata')
```
`image.test.ts` (immagini create con sharp nel test):
```ts
it('riduce dentro 1024×1024 e dà un JPEG') // 1200×2036 PNG → jpeg, height 1024, width ≤ 1024
it('non ingrandisce')                      // 500×800 → 500×800, jpeg
it('accetta WebP')                         // 1200×2036 webp → jpeg, height 1024
```
`ollama.test.ts` (con un `fetch` finto):
```ts
it('manda modello, opzioni, prompt e immagine come da spec') // '…/api/chat'; corpo uguale a quello sopra; images[0] = base64 del jpeg
it('legge le righe della risposta')
it('Ollama spento → OllamaUnavailable "Ollama non è avviato: lancia `bun run dev`"') // fetch rifiuta con TypeError
it('modello mancante → "Modello non trovato: lancia `bun run dev:bootstrap`"')         // 404 { error: "model 'qwen3-vl:4b-instruct' not found" }
it('modello chiuso o risposta senza tempi → OllamaUnavailable')                        // 500 { error: 'model runner has unexpectedly stopped' }; 200 senza total_duration
it('annullato → rilancia il motivo, non OllamaUnavailable')
it('unloadModel chiede keep_alive 0; con Ollama spento non rifiuta') // '…/api/generate', corpo { model, keep_alive: 0 }
```
- [ ] **Step 2:** `bun install`; `cd packages/reader && bunx vitest run` → FAIL.
- [ ] **Step 3:** implementa i tre file e un `index.ts` che li esporta.
- [ ] **Step 4:** rilancia → PASS; `bun run typecheck` → ok.
- [ ] **Step 5: commit** `feat(reader): pagina del volantino letta da Qwen3-VL via Ollama`

### Task 4: DB e archivio dei volantini (scansione, elenco, pulizia)

**Files:**
- Modify: `packages/db/src/schema.ts`, `packages/db/src/index.ts`
- Create: `packages/db/src/migrations/0004_volantini_flyers_drop.sql` e `0005_volantini_qwen.sql` (generate)
- Rewrite: `services/api/src/modules/volantini/flyer-store.ts`, `flyer-store.test.ts`
- Modify: `services/api/src/modules/volantini/schema.test.ts`, `deps.ts`, `jobs.ts`, `jobs.test.ts`, `test-app.ts`

Tabelle (snake_case, timestamp `withTimezone`):

| Tabella | Colonne |
|---|---|
| `volantini_flyers` | `id` uuid PK `defaultRandom`; `dc_flyer_id` text not null **unique**; `url` text not null; `retailer_slug` text null; `retailer_name` text not null; `title` text null; `image_url` text not null; `category_slug` text not null; `validity` text null; `expires_on` date (`mode: 'string'`) null; `publication_id` text null; `status` text `$type<FlyerStatus>()` not null default `'idle'`; `error` text null; `pages_total` integer null; `pages_read` integer not null default 0; `queued_at` e `downloaded_at` timestamptz null; `last_seen_at` timestamptz not null default now |
| `volantini_flyer_products` | `id` uuid PK; `flyer_id` uuid FK → flyers **cascade**; `page` integer not null; `position` integer not null; `name` text not null; `price` doublePrecision null; **unique** (`flyer_id`, `page`, `position`) |
| `volantini_place_flyers` | `place_key` text; `flyer_id` uuid FK → flyers **cascade**; `distance` text null; `seen_at` timestamptz not null default now; PK (`place_key`, `flyer_id`) |
| `volantini_shopping_items` | in più `page` integer null |
| `volantini_download_settings` | `id` smallint PK default 1; `level` text `$type<DownloadLevel>()` not null default `'medium'` (una riga sola, come `volantini_catalog_state`) |

`FlyerStatus` e `DownloadLevel` in `schema.ts` sono tipi locali identici a quelli del model, perché `@rc/db` non dipende da `@rc/dc`. Tipi esportati: `VolantiniFlyer`, `NewVolantiniFlyer`, `VolantiniFlyerProduct`, `NewVolantiniFlyerProduct`, `VolantiniPlaceFlyer`, `NewVolantiniPlaceFlyer`.

**Interfaces:**
- Consumes: `FoundFlyers`, `flyerIdOf`, `normalize`, `placeKey`, `romeDay`, `isPastExpiry`, `SavedFlyer` (Task 1).
- Produces (`flyer-store.ts`):

```ts
export const FLYER_KEEP_DAYS = 7;
/** Le insegne del preset, con lo stesso confronto di findFlyers: slug, oppure nome esatto normalizzato. */
export function chosenRetailer(retailers: Flyer[]): (f: { retailerSlug: string | null; retailerName: string }) => boolean;
export interface FlyerStore {
  saveScan(scan: { placeKey: string; retailers: Flyer[]; found: FoundFlyers }): Promise<void>;
  listForPlace(placeKey: string, retailers: Flyer[]): Promise<{ scannedAt: string | null; flyers: SavedFlyer[] }>;
  deleteExpired(): Promise<number>;
}
export function createFlyerStore(db: Database, now?: () => Date): FlyerStore;
```
`saveScan`, in una transazione:
1. Ogni scheda con `flyerIdOf(url)` si salva per `dc_flyer_id`. Si aggiornano i dati della scheda e `last_seen_at`; stato, pagine, scadenza, codice della pubblicazione e prodotti restano come sono. Una scheda senza `flyerId` si salta.
2. Si tolgono i collegamenti della località ai volantini delle insegne scelte la cui `category_slug` è in `found.readCategories`. Il filtro sulle insegne si fa in JS, con `chosenRetailer`.
3. Si collegano i volantini trovati, aggiornando `distance` e `seen_at`.

`listForPlace`:
- restituisce i volantini collegati alla località, delle insegne scelte, con la distanza del collegamento e `expired = isPastExpiry(expiresOn, now())`, ordinati per insegna e nome proprio;
- `scannedAt` è il `seen_at` più recente tra quei collegamenti, in ISO, oppure `null`.

`deleteExpired` cancella:
- i volantini con `expires_on` < `romeDay(now)` − 7 giorni;
- quelli senza `expires_on` con `last_seen_at` più vecchio di 7 giorni.

Restituisce quanti ne ha cancellati; prodotti e collegamenti vanno via in cascata.

- [ ] **Step 1: migrazioni.**
  1. `bun run db:backup`.
  2. Togli da `schema.ts` le due tabelle di oggi e genera `cd packages/db && DATABASE_URL=postgres://rc:rc@localhost:5433/risparmiocasa bunx drizzle-kit generate --name volantini_flyers_drop`.
  3. Aggiungi le tabelle nuove (anche `volantini_download_settings`) e `page`, poi genera `--name volantini_qwen`.
  4. Controlla che `0004` contenga solo `DROP TABLE` e `0005` solo `CREATE` e `ADD COLUMN`.
  5. `bun run db:test`.

  Le migrazioni sono due perché drizzle-kit, quando una tabella perde e guadagna colonne insieme, chiede in modo interattivo se sono rinominate.
- [ ] **Step 2: test** in `flyer-store.test.ts` (`describeWithTestDb`). Aggiorna anche `schema.test.ts`: `dc_flyer_id` unico, e cancellare un volantino cancella prodotti e collegamenti.
```ts
it('una scansione salva i volantini e li collega alla località con la distanza')
it('stesso volantino con sp diverso o da due località: una riga sola, salvata senza sp') // 1 riga in volantini_flyers, 2 collegamenti
it('una nuova scansione toglie solo i collegamenti delle insegne scansionate; il volantino resta')
// la località ha lidl e coop; riscansione con [lidl] e nessuna scheda → lidl scollegato (riga e prodotti restano), coop collegato
it('una categoria non letta non toglie i volantini delle sue insegne') // readCategories senza 'iper-e-super' → lidl resta collegato
it('la scansione non tocca stato, pagine e prodotti di un volantino scaricato')
it("elenco: solo le insegne del preset; scaduto calcolato all'ora italiana")
// expires_on ieri → expired true; oggi → false; null → false
it('pulizia: 7 giorni dopo la scadenza, con prodotti e collegamenti')
// expires_on '2026-12-16': now 2026-12-23T12:00 a Roma → resta; 2026-12-24T12:00 → cancellato, 0 prodotti, 0 collegamenti
it("pulizia: senza scadenza, 7 giorni dopo l'ultima scansione") // last_seen_at −8 giorni → cancellato; −6 → resta
```
- [ ] **Step 3:** `cd services/api && TEST_DATABASE_URL=postgres://rc:rc@localhost:5433/risparmiocasa_test bunx vitest run src/modules/volantini/flyer-store.test.ts src/modules/volantini/schema.test.ts` → FAIL.
- [ ] **Step 4:** riscrivi `flyer-store.ts`. Con lo store di oggi spariscono la cache in memoria dei volantini senza prodotti e `inFlight`. Intanto:
  - in `deps.ts`, la ricerca di oggi, che resta fino al Task 7, legge la pagina senza cache: `flyerPage: (f, s) => untilAborted(fetchFlyerPage(f.url ?? ''), s)`;
  - `jobs.ts` chiama `deleteExpired` al posto di `deleteUnused`, con `flyers: Pick<FlyerStore, 'deleteExpired'>`;
  - `fakeDeps` si adegua.
- [ ] **Step 5:** rilancia → PASS; `cd services/api && TEST_DATABASE_URL=… bunx vitest run` → PASS; `bun run typecheck` → ok.
- [ ] **Step 6:** migra il DB di sviluppo con `cd packages/db && DATABASE_URL=postgres://rc:rc@localhost:5433/risparmiocasa bun run db:migrate`.
  - Si perdono i 4 volantini della cache, ed è voluto.
  - Preset, lista e insegne restano: controllalo con un `count(*)` prima e dopo.
- [ ] **Step 7: commit** `feat(volantini): tabelle per volantini scaricati, collegamenti alle località e pulizia`

### Task 5: la coda di scaricamento

**Files:**
- Create: `services/api/src/modules/volantini/download-store.ts`, `download-queue.ts`, `download-queue.test.ts`
- Modify: `services/api/package.json` (dipendenza `"@rc/reader": "workspace:*"`)

**Interfaces:**
- Consumes:
  - `FlyerMeta`, `PageImage`, `romeDay`, `QueueState`, `DownloadLevel`, `DOWNLOAD_LEVELS`, `DEFAULT_LEVEL`, `HttpError` (Task 1–2);
  - `ReadProduct`, `OllamaUnavailable` (Task 3);
  - le tabelle del Task 4.
- Produces:

```ts
// download-store.ts
export interface QueuedFlyer { id: string; url: string; publicationId: string | null; pagesRead: number }
export interface DownloadStore {
  /** idle o error, non scaduti → queued (queued_at = ora, error = null). */
  enqueue(ids: string[]): Promise<void>;
  /** queued o downloading → idle; le pagine lette restano. */
  cancel(id: string): Promise<void>;
  /** downloading → queued: in un processo nuovo nessun volantino è in lettura. */
  requeueInterrupted(): Promise<void>;
  /** Il queued più vecchio (queued_at, poi id), passato a downloading in una sola istruzione SQL; null se non ce n'è. */
  next(): Promise<QueuedFlyer | null>;
  saveMeta(id: string, meta: FlyerMeta): Promise<void>;
  setPagesTotal(id: string, total: number): Promise<void>;
  /**
   * In una transazione, solo se è ancora downloading: pages_read = pagesRead e
   * prodotti della pagina sostituiti (position da 1). false se annullato o cancellato.
   */
  savePage(id: string, page: number, pagesRead: number, products: ReadProduct[]): Promise<boolean>;
  /** downloading → downloaded (downloaded_at = ora). Niente se non è più downloading. */
  finish(id: string): Promise<void>;
  /** downloading → error col messaggio. Niente se non è più downloading. */
  fail(id: string, message: string): Promise<void>;
  /** Il livello salvato; senza riga, DEFAULT_LEVEL. */
  level(): Promise<DownloadLevel>;
  setLevel(level: DownloadLevel): Promise<void>;
}
export function createDownloadStore(db: Database, now?: () => Date): DownloadStore;

// download-queue.ts
export const MEMORY_RECHECK = 15_000;
export interface ReaderDeps {
  meta(url: string, signal: AbortSignal): Promise<FlyerMeta>;
  pages(publicationId: string, signal: AbortSignal): Promise<PageImage[]>;
  image(url: string, signal: AbortSignal): Promise<Uint8Array>;
  fit(image: Uint8Array): Promise<Uint8Array>;
  read(jpeg: Uint8Array, signal: AbortSignal): Promise<ReadProduct[]>;
  availableMemory(): Promise<number>; // byte
  wait(ms: number, signal: AbortSignal): Promise<void>;
  /** Toglie il modello dalla memoria (livello Basso, a coda vuota). */
  unload(): Promise<void>;
  now(): number; // ms, per misurare quanto dura una pagina
}
export interface DownloadQueue {
  /** Mette in coda, toglie lo stop e fa girare la coda. */
  enqueue(ids: string[]): Promise<void>;
  /** Annulla; se è il volantino in lettura, interrompe la richiesta. */
  cancel(id: string): Promise<void>;
  /** ferma → attiva, e fa girare la coda. */
  resume(): void;
  /** Fa girare la coda: è il lavoro all'avvio. */
  start(): void;
  state(): QueueState;
  level(): Promise<DownloadLevel>;
  /** Vale dalla pagina successiva. */
  setLevel(level: DownloadLevel): Promise<void>;
  /** Si risolve quando la coda non ha più niente da fare (per i test). */
  settled(): Promise<void>;
}
export function createDownloadQueue(store: DownloadStore, deps: ReaderDeps): DownloadQueue;
/** MemAvailable da /proc/meminfo; se manca, os.freemem(). */
export function availableMemory(): Promise<number>;
/** Come setTimeout, ma finisce subito se il segnale si annulla. */
export function wait(ms: number, signal: AbortSignal): Promise<void>;
```
Il giro della coda:
```
run():  pending = true; se un giro è già in corso, basta così
giro:   la prima volta nel processo: store.requeueInterrupted()
        finché pending e stato ≠ ferma:
          pending = false
          finché (f = store.next()) e stato ≠ ferma: scarica(f), con un AbortController suo
        lastPageMs = 0
        stato ≠ ferma e DOWNLOAD_LEVELS[store.level()].unloadWhenIdle → deps.unload()
scarica(f):
  manca publicationId → deps.meta(url) → saveMeta
    manca ancora → fail('Codice della pubblicazione non trovato nella pagina di dc')
  pages = deps.pages(publicationId)
    vuota → fail('Il visualizzatore non ha pagine per questo volantino')
  setPagesTotal(pages.length)
  per i da f.pagesRead a pages.length − 1:
    livello = DOWNLOAD_LEVELS[store.level()]          (riletto a ogni pagina)
    pausa: lastPageMs > 0 e livello.rest > 0 → wait(livello.rest × lastPageMs)
    memoria: finché availableMemory() < livello.minFreeGb GB
               → stato { paused, availableGb: floor(GB), neededGb: livello.minFreeGb }, wait(MEMORY_RECHECK)
             poi stato attiva
    inizio = now(); products = read(fit(image(pages[i].imageUrl))); lastPageMs = now() − inizio
    savePage(f.id, pages[i].page, i + 1, products) falso → fine: annullato o cancellato
  finish(f.id)
errori:
  segnale annullato → niente (lo stato l'ha già messo cancel)
  OllamaUnavailable → fail(f.id, err.message); stato { stopped, reason: err.message }
  HttpError 404 sulla pagina di dc → fail('Il volantino non è più su dc')
  altro → fail(f.id, err.message), e si passa al successivo
```
`pending` serve per uno Scarica che arriva mentre il giro sta finendo: senza, resterebbe in coda. `lastPageMs` passa da un volantino al successivo (la pausa vale anche fra volantini) e si azzera a coda vuota.

Preparazione dei test (`describeWithTestDb`):
- lo store è vero, sul DB di test; i volantini si inseriscono direttamente;
- i `deps` sono finti:
  - `read` restituisce prodotti diversi per pagina e si può trattenere con una promessa;
  - `wait` registra le chiamate e si risolve subito;
  - `availableMemory` vale 16 GB, salvo dove detto;
  - `now` avanza di 20 s a ogni `read`;
  - livello Alto, salvo dove detto (così i test di prima non vedono pause).

- [ ] **Step 1: test** (`download-queue.test.ts`):
```ts
it('scarica pagina per pagina: prodotti con pagina e ordine, poi scaricato')
// 3 pagine → status 'downloaded', pages_total 3, pages_read 3, downloaded_at impostato,
// publication_id ed expires_on dal meta, prodotti (page, position) = (1,1) (1,2) (2,1) …
it('un volantino alla volta, in ordine di richiesta') // enqueue([A]) poi enqueue([B]): meta di A prima di B; mai due read insieme
it('Annulla durante la lettura: la pagina si scarta, torna da scaricare con le pagine lette')
// read di pag. 2 trattenuta; cancel(A) → subito 'idle'; si libera read → nessun prodotto di pag. 2, pages_read 1, ancora 'idle'
// enqueue([A]) → image chiamata solo per pag. 2 e 3; nessun doppione
it('Annulla di un volantino in coda: torna da scaricare, non si legge')
it('riavvio: un volantino rimasto in scaricamento torna in coda e riparte dalla prima pagina non letta')
// riga 'downloading', pages_read 2 di 3, prodotti di pag. 1–2; coda nuova .start() → image solo per pag. 3
it('Ollama spento: errore sul volantino, coda ferma, gli altri restano in coda; Riprendi riparte')
// read rifiuta OllamaUnavailable per A → A 'error' col messaggio; B 'queued'; state() = { state: 'stopped', reason }
// read sistemata, resume() → B 'downloaded'; enqueue([A]) (Riprova) → A 'downloaded'
it('un errore del singolo volantino non ferma la coda') // pages rifiuta HttpError 500 per A → A 'error'; B 'downloaded'; state 'active'
it('nessuna pagina dal visualizzatore → errore')
it('memoria sotto 8 GB: in pausa senza leggere, poi riprende da sola')
// availableMemory 5 GB poi 9 GB → durante wait state() = { state: 'paused', availableGb: 5, neededGb: 8 }; poi read; alla fine 'active'
it('un volantino scaduto non entra in coda') // expires_on ieri → enqueue → resta 'idle'
it('un volantino cancellato durante la lettura: la coda passa al successivo')
// la riga di A si cancella mentre read è trattenuta → B 'downloaded', nessun errore non gestito
it('Medio: prima di ogni pagina successiva riposa metà della precedente, anche fra volantini')
// A di 2 pagine, B di 1: wait(10_000) prima di A/p2 e prima di B/p1; nessuna pausa dopo l'ultima pagina
it('Basso: riposa quanto la pagina e chiede 12 GB liberi')
// wait(20_000) fra le pagine; availableMemory 10 GB → { state: 'paused', availableGb: 10, neededGb: 12 }
it('Basso: a coda vuota libera il modello; Medio e Alto no') // unload chiamata una volta, solo a Basso
it('il livello cambiato vale dalla pagina successiva') // a Medio, setLevel('high') durante la read di pag. 1 → nessuna pausa prima di pag. 2
it('livello salvato: senza riga è medio; setLevel lo cambia') // store.level() === 'medium'; setLevel('low') → 'low'
```
- [ ] **Step 2:** `cd services/api && TEST_DATABASE_URL=… bunx vitest run src/modules/volantini/download-queue.test.ts` → FAIL.
- [ ] **Step 3:** implementa `download-store.ts` e `download-queue.ts`.
- [ ] **Step 4:** rilancia → PASS; `bun run typecheck` → ok.
- [ ] **Step 5: commit** `feat(volantini): coda di scaricamento, un volantino alla volta`

### Task 6: la ricerca locale

**Files:**
- Modify: `services/api/src/modules/volantini/flyer-store.ts`, `flyer-store.test.ts`

**Interfaces:**
- Consumes: `normalizeQueries`, `filterProducts`, `categoryBySlug` e `BASE_URL` (dc); `SearchResult` (Task 1); `chosenRetailer` (Task 4).
- Produces: `FlyerStore.search(placeKey: string, retailers: Flyer[], products: ProductQuery[]): Promise<SearchResult>`.

**Quali volantini entrano:** quelli collegati alla località, delle insegne scelte (`chosenRetailer`), in stato `downloaded`, scaduti compresi.

**Come diventa ogni volantino:** un `Flyer` con:
- `name: retailerName` e `slug: retailerSlug`, se c'è;
- `url` e `imageUrl`;
- `category`: `categoryBySlug(categorySlug)`, altrimenti `{ name: categorySlug, url: `${BASE_URL}/${categorySlug}` }`;
- `title`, `validity` e la `distance` del collegamento, quando ci sono;
- `validUntil: expiresOn`, se c'è;
- `products`: i suoi prodotti, in ordine di pagina e posizione, filtrati con `filterProducts`. Le regole sono quelle di oggi: tutte le parole, prezzo massimo sul prezzo finale. Ogni prodotto è `{ name, imageUrl: null, price, page, query }`.

**I volantini senza risultati:** un volantino in cui non si trova niente resta nella lista, perché conta tra i volantini cercati.

**`notDownloaded`:** i volantini collegati delle insegne scelte che non sono `downloaded` e non sono scaduti.

- [ ] **Step 1: test** (in `flyer-store.test.ts`):
```ts
it('cerca solo nei volantini scaricati della località e delle insegne del preset')
// A lidl scaricato e collegato; B lidl scaricato in un'altra località; C coop scaricato ma coop non scelta;
// D lidl 'idle' con pagine lette → solo A
it('tutte le parole in qualunque ordine, senza maiuscole e accenti; prezzo massimo sul prezzo finale')
// 'pizza margherita' trova 'Pizza Buitoni Margherita'; maxPrice 1 esclude 1,29 e i prezzi mancanti
it('ogni prodotto ha la sua pagina e la query; validUntil è la scadenza')
it('gli scaduti scaricati entrano; i non scaricati si contano senza gli scaduti')
// scaduto e scaricato → tra i flyers; idle, queued ed error non scaduti → notDownloaded 3; idle scaduto → non contato
```
- [ ] **Step 2:** `cd services/api && TEST_DATABASE_URL=… bunx vitest run src/modules/volantini/flyer-store.test.ts` → FAIL.
- [ ] **Step 3:** implementa `search`: una query per i volantini, una per i loro prodotti, il filtro in JS.
- [ ] **Step 4:** rilancia → PASS; `bun run typecheck` → ok.
- [ ] **Step 5: commit** `feat(volantini): ricerca locale nei volantini scaricati`

### Task 7: route API, pagina nella lista della spesa, via la ricerca in flusso

**Files:**
- Modify: `services/api/src/modules/volantini/router.ts`, `schemas.ts`, `deps.ts`, `test-app.ts`, `user-data.ts`, `user-data.test.ts`
- Create: `services/api/src/modules/volantini/router.flyers.test.ts`. Delete: `router.search.test.ts`.
- Modify (dc):
  - `packages/dc/src/server/scrape.ts`: via `scrapeFlyersStream`, `readFlyer` e `ScrapeDeps`;
  - `packages/dc/src/server/flyers.ts`: via `fetchFlyerPage`, `parseFlyerPage` e la lettura dei prodotti dal JSON-LD;
  - `server/index.ts` e i test relativi.

  `ScrapeMessage` e `ScrapeRequest` in `model/types.ts` **restano**: li usa ancora il sito e vanno via nel Task 10.
- Regenerate: `services/api/openapi.json`, `packages/api-client/src/schema.gen.ts`

**Interfaces:**
- Consumes:
  - `FlyerStore` (Task 4 e 6), `DownloadQueue`, `availableMemory`, `wait` (Task 5);
  - `findFlyers`, `placeKey`, `getNearbyFlyers`, `fetchFlyerMeta`, `listPages`, `fetchImage` (Task 1–2);
  - `fitForModel`, `readPage`, `unloadModel`, `OLLAMA_DEFAULT_URL` (Task 3).
- Produces:

```ts
export interface VolantiniDeps {
  catalog: CatalogStore;
  flyers: FlyerStore;
  queue: DownloadQueue;
  searchPlaces: (q: string) => Promise<PlaceSuggestion[]>;
  reversePlace: (lat: number, lng: number) => Promise<Place | null>;
  nearbyFlyers: NearbyFlyers;
}
```
`defaultVolantiniDeps` crea la coda così:
```ts
queue = createDownloadQueue(createDownloadStore(db), {
  meta: fetchFlyerMeta,
  pages: listPages,
  image: fetchImage,
  fit: fitForModel,
  read: (jpeg, signal) => readPage(jpeg, { url: process.env.OLLAMA_URL ?? OLLAMA_DEFAULT_URL, signal }),
  availableMemory,
  wait,
  unload: () => unloadModel({ url: process.env.OLLAMA_URL ?? OLLAMA_DEFAULT_URL }),
  now: Date.now,
});
```

Le route sono tutte JSON tipizzate con zod-openapi. `place` e `retailers` usano gli schemi di `place` e `flyers` dell'attuale `VolantiniSearchBodySchema`.

| Route | Corpo | Risposta |
|---|---|---|
| `POST /scan` | `{ place, retailers }` | 200 `ScanResult`: `findFlyers` → `saveScan` → `listForPlace` + `queue.state()` + `errors` |
| `POST /flyers` | `{ place, retailers }` | 200 `PlaceFlyers` (con `level: await queue.level()`) |
| `POST /flyers/download` | `{ ids: uuid[] (almeno 1) }` | 204 (`queue.enqueue`) |
| `POST /flyers/cancel` | `{ id: uuid }` | 204 (`queue.cancel`) |
| `POST /queue/resume` | — | 204 |
| `PUT /queue/level` | `{ level: 'low' \| 'medium' \| 'high' }` | 204 (`queue.setLevel`) |
| `POST /search` | `{ place, retailers, products }` | 200 `SearchResult` |

Schemi nuovi in `schemas.ts`:
- `VolantiniPlaceRetailersSchema`;
- `VolantiniSearchBodySchema`, ora con `retailers` e senza `searchId`;
- `VolantiniSavedFlyerSchema`, `VolantiniQueueStateSchema` (unione su `state`), `VolantiniPlaceFlyersSchema`, `VolantiniScanResultSchema`;
- `VolantiniSearchResultSchema`, con `page` nei prodotti;
- `VolantiniDownloadBodySchema`, `VolantiniCancelBodySchema`, `VolantiniLevelBodySchema`.

`VolantiniShoppingItemSchema` ha in più `page: z.number().int().positive().optional()`. `user-data.ts` lo salva e lo rilegge dalla colonna `page`: `null` nel DB ↔ campo assente.

Spariscono:
- `POST /search/cancel`, la mappa `running`, `readSearchBody`, `writeLines` e `hono/streaming`;
- `deps.search`, `scrapeFlyersStream` e la lettura dei prodotti dal JSON-LD;
- le fixture e i test che servivano solo a quella lettura. `flyer.html` resta per `parseFlyerMeta`.

- [ ] **Step 1: test**

`router.flyers.test.ts` (con `testApp(fakeDeps({...}))`):
```ts
it('POST /scan legge le categorie, salva e risponde con elenco, coda ed errori')
// nearbyFlyers finto; flyers.saveScan registra { placeKey: '44.063,12.565', retailers, found }; risposta { scannedAt, flyers, queue, errors }
it('POST /flyers risponde con i volantini della località, lo stato della coda e il livello')
it('POST /flyers/download mette in coda gli id → 204')
it('POST /flyers/download con id non uuid o lista vuota → 400')
it('POST /flyers/cancel → 204 e annulla quel volantino')
it('POST /queue/resume → 204')
it('PUT /queue/level salva il livello → 204; un livello sconosciuto → 400')
it('POST /search risponde JSON con i volantini e i non scaricati')
it('JSON malformato → 400 con un messaggio corto, senza stack')
it('/scan, /flyers/download, /queue/level e /search mandati da un altro sito → 403')
it('/search/cancel non esiste più → 404')
```
`user-data.test.ts`:
```ts
it('il numero di pagina di un prodotto in lista si salva e si rilegge; senza, resta senza')
```
- [ ] **Step 2:** `cd services/api && TEST_DATABASE_URL=… bunx vitest run src/modules/volantini/router.flyers.test.ts src/modules/volantini/user-data.test.ts` → FAIL.
- [ ] **Step 3:** implementa route, schemi, `deps.ts` e `fakeDeps`, e togli il codice elencato sopra, anche in `packages/dc`.
- [ ] **Step 4:** rilancia → PASS. Poi `cd services/api && TEST_DATABASE_URL=… bunx vitest run` e `cd packages/dc && bunx vitest run` → PASS.
- [ ] **Step 5:** `cd services/api && bun run build`; `cd packages/api-client && bun run generate`; `bun run typecheck` → ok. Il sito usa ancora `ScrapeMessage` e la route vecchia fuori dal client tipizzato: compila lo stesso, e gli e2e usano il mock.
- [ ] **Step 6: commit** `feat(volantini): route per scansione, scaricamento e ricerca locale; via la ricerca in flusso`

### Task 8: lavori in background e Ollama nel progetto

**Files:**
- Modify: `services/api/src/modules/volantini/jobs.ts`, `jobs.test.ts`
- Create:
  - `services/ollama/package.json`: `"name": "@rc/ollama"`, `"private": true`, `"type": "module"`, script `"dev": "bun run serve.ts"`, `"setup": "bun run setup.ts"` e `"typecheck": "tsc --noEmit"`, dipendenza `"@rc/reader": "workspace:*"`;
  - `services/ollama/tsconfig.json`, come in `packages/dc` (così `bun run typecheck` lo controlla);
  - `services/ollama/paths.ts`, `setup.ts`, `serve.ts`.
- Modify:
  - `scripts/dev-bootstrap.ts`;
  - `.gitignore`, con `.ollama/`;
  - `turbo.json`, con `OLLAMA_URL` in `globalPassThroughEnv`;
  - `.env.example`, con `# OLLAMA_URL=http://127.0.0.1:11434`.

**Interfaces:**
```ts
export function startVolantiniJobs(opts: {
  env: Record<string, string | undefined>;
  catalog: Pick<CatalogStore, 'startAutoUpdate'>;
  flyers: Pick<FlyerStore, 'deleteExpired'>;
  queue: Pick<DownloadQueue, 'start'>;
}): (() => void) | null;

// services/ollama/paths.ts
export const OLLAMA_VERSION = '0.40.4';
export const ROOT: string;   // <repo>/.ollama, da import.meta.url
export const BIN: string;    // ROOT/bin/ollama
export const MODELS: string; // ROOT/models
export const CACHE: string;  // ~/.cache/dvc-extraction-test (os.homedir())
export function serveEnv(): Record<string, string>;
// { OLLAMA_MODELS: MODELS, OLLAMA_VULKAN: '1', OLLAMA_IGPU_ENABLE: '1', OLLAMA_HOST: '127.0.0.1:11434',
//   OLLAMA_KEEP_ALIVE: '10m', OLLAMA_MAX_LOADED_MODELS: '1' }
export function hasModel(): boolean; // esiste MODELS/manifests/registry.ollama.ai/library/qwen3-vl/4b-instruct
```
`setup.ts` si può lanciare più volte senza danni:
1. **Programma.** Se `BIN` manca:
   - se c'è `CACHE`, copia `CACHE/ollama` (con `bin/` e `lib/`) in `ROOT`, con hard link (`cp -al`) e, se non si può, con `cp -a`;
   - altrimenti scarica `https://github.com/ollama/ollama/releases/download/v0.40.4/ollama-linux-amd64.tar.zst` (nome verificato il 12/12) ed estrailo con `tar --zstd -x -C ROOT`.
2. **Versione.** Controlla che `BIN --version` contenga `0.40.4`; se no, avvisa soltanto.
3. **Modello.**
   - Se `hasModel()` è vero, ha finito.
   - Se c'è `CACHE/models`, lo copia in `MODELS` con hard link, come sopra.
   - Altrimenti:
     1. avvia `BIN serve` con `serveEnv()`;
     2. aspetta che `GET http://127.0.0.1:11434/api/version` risponda, al massimo 30 s;
     3. lancia `BIN pull qwen3-vl:4b-instruct`;
     4. ferma il server.

`serve.ts`, lanciato da `bun run dev`:
- se `BIN` manca, stampa "Ollama non preparato: lancia `bun run dev:bootstrap`" ed esce con 0;
- se `${OLLAMA_URL ?? OLLAMA_DEFAULT_URL}/api/version` risponde, stampa "Ollama già avviato su …" ed esce con 0;
- altrimenti avvia `systemd-run --user --scope --collect -q env <serveEnv> nice -n 10 BIN serve` con `stdio: 'inherit'`, oppure direttamente `nice -n 10 BIN serve` se `systemd-run` non c'è, ed esce col suo codice.

Nessun `--unit` fisso: un'unità rimasta da un'uscita brusca bloccherebbe il riavvio.

- [ ] **Step 1: test** (`jobs.test.ts`):
```ts
it('con VOLANTINI_JOBS=off non parte niente') // né startAutoUpdate, né deleteExpired, né queue.start
it("altrimenti aggiorna l'elenco, pulisce subito e ogni 6 ore e fa ripartire la coda una volta")
it('una pulizia che fallisce viene registrata, non diventa un errore non gestito')
```
- [ ] **Step 2:** `cd services/api && bunx vitest run src/modules/volantini/jobs.test.ts` → FAIL.
- [ ] **Step 3:** implementa `jobs.ts`. `dev.ts` passa già tutto `defaultVolantiniDeps()`, che ora contiene `queue`. → PASS.
- [ ] **Step 4:** crea `services/ollama/`; lancia `bun install`; in `dev-bootstrap.ts`, dopo il database di test, aggiungi `console.log('→ Ollama e il modello (in .ollama/)'); run('bun', ['run', 'setup'], 'services/ollama');`.
- [ ] **Step 5: verifica a mano.** Se c'è un `bun run dev` acceso, fermalo prima.
  1. `bun run dev:bootstrap`: il passo Ollama copia da `~/.cache` senza scaricare. Lanciato una seconda volta non fa niente.
  2. `du -sh .ollama`.
  3. `bun run dev`: `@rc/ollama` risulta in ascolto e `curl -s http://127.0.0.1:11434/api/version` → `{"version":"0.40.4"}`.
  4. Ctrl+C ferma anche Ollama: `curl` non risponde più.
- [ ] **Step 6:** `git status` non mostra `.ollama/`; `bun run typecheck` → ok.
- [ ] **Step 7: commit** `feat(volantini): Ollama nel progetto, avviato da bun run dev; la coda riparte all'avvio`

### Task 9: sito — il pannello dei volantini

**Files:**
- Create: `apps/web/src/features/volantini/lib/flyers.ts`, `lib/flyers.test.ts`, `lib/useFlyers.ts`, `components/FlyersPanel.tsx`
- Delete: `components/FlyerStrip.tsx`
- Modify:
  - `lib/useVolantini.tsx`, con `flyers: FlyersState` nel contesto;
  - `components/PresetSummary.tsx`, con `children` mostrati fra il preset e Cerca;
  - `components/ResultsView.tsx`, con il pannello al posto di `FlyerStrip`, dentro `PresetSummary`.
- Modify: `apps/web/e2e/volantini-mock.ts`, `apps/web/e2e/volantini.spec.ts`

**Interfaces:**
- Consumes: `SavedFlyer`, `PlaceFlyers`, `ScanResult`, `QueueState`, `DownloadLevel` e `DOWNLOAD_LEVELS` (`@rc/dc/model`); le route del Task 7 col client tipizzato (`client.POST('/api/volantini/flyers', …)` e le altre).
- Produces:

```ts
// lib/flyers.ts
export function statusText(f: SavedFlyer): string;
// 'da scaricare' | 'in coda' | `in scaricamento ${pagesRead}/${pagesTotal ?? '?'}` | 'scaricato' | 'errore'
// scaduto e non scaricato → 'scaduto'; scaricato e scaduto → 'scaricato, scaduto'
export function actionFor(f: SavedFlyer): 'download' | 'cancel' | 'retry' | null;
// idle non scaduto → download; queued o downloading → cancel; error non scaduto → retry; altrimenti null
export const toDownload: (flyers: readonly SavedFlyer[]) => string[]; // gli idle non scaduti (Scarica tutti)
export const isBusy: (data: PlaceFlyers) => boolean; // qualcuno queued o downloading, oppure coda in pausa
export function panelSummary(data: PlaceFlyers, now: Date): string;
// '5 trovati, 1 scaricato · scansione di oggi 10:32' | '… di ieri 18:05' | '… del 10/12 09:00'
// scannedAt null → 'Nessuna scansione per questa località'
export function queueNotice(queue: QueueState): string | null;
// paused → `In pausa: servono ${neededGb} GB di memoria libera, ora ${availableGb}`; stopped → reason; active → null

// lib/useFlyers.ts
export interface FlyersState {
  data: PlaceFlyers | null;
  scanning: boolean;
  error: string | null;   // server non raggiungibile
  scanErrors: string[];   // le categorie non lette dall'ultima scansione
  scan(): void;
  download(ids: string[]): void;
  cancel(id: string): void;
  resume(): void;
  setLevel(level: DownloadLevel): void;
}
export function useFlyers(client: ApiClient, request: { place: Place; retailers: Flyer[] } | null): FlyersState;
```

**`useFlyers`:**
- legge `POST /flyers` quando cambiano la località o le insegne del preset (chiave: `placeKey` più slug e nomi);
- rilegge dopo ogni azione;
- interroga ogni **3 s** finché `isBusy`, poi smette.

**Provider:** passa `request = { place, retailers: knownRetailers(active.retailers, catalog.bySlug).map(toSelection) }`; senza preset attivo, `null`.

**`FlyersPanel`**, come lo schizzo della spec:
- intestazione `Volantini vicini · ${panelSummary}` con **Scansiona** e **Scarica tutti**, spento se `toDownload` è vuoto;
- la scelta **Risorse** (Basso, Medio, Alto, etichette da `DOWNLOAD_LEVELS`), sul `level` di `data`; cambiarla manda `PUT /queue/level` e rilegge;
- per ogni volantino:
  - copertina piccola, insegna, nome proprio, distanza e `statusText`;
  - in scaricamento, una barra con `role="progressbar"` e `aria-label="Pagine lette di ${insegna}"`;
  - il pulsante di `actionFor`: **Scarica**, **Annulla** o **Riprova**;
  - sugli scaricati, la spunta **nei risultati**: quella di `FlyerStrip`, chiave `url`, con "Tutti";
- `queueNotice` in un riquadro ambra, con **Riprendi** se la coda è ferma;
- `scanErrors` in ambra.

**Mock (`volantini-mock.ts`):**
- opzioni nuove:
  - `flyers?: PlaceFlyers | PlaceFlyers[]`: con una lista, ogni `POST /flyers` dà la successiva e l'ultima si ripete;
  - `scan?: ScanResult`;
- route nuove:
  - `POST /scan` risponde `scan`, oppure il primo `flyers` con `errors: []`;
  - `POST /flyers/download`, `/flyers/cancel` e `/queue/resume` rispondono 204 e si registrano in `mock.posts`;
  - `PUT /queue/level` risponde 204 e si registra in `mock.puts`;
- dato predefinito `FLYERS`, cioè i cinque volantini dello schizzo:
  - Lidl scaricato;
  - Coop in scaricamento, 12/40;
  - Conad in coda;
  - Eurospin da scaricare;
  - MD in errore.

- [ ] **Step 1: test unitari** (`flyers.test.ts`): un caso per ciascuna riga dei commenti qui sopra.
  - Stati, scaduti compresi.
  - Azioni.
  - `toDownload` senza scaduti né errori.
  - `isBusy` con la coda in pausa.
  - `panelSummary` per oggi, ieri, un'altra data e nessuna scansione, al singolare e al plurale.
  - `queueNotice`.
- [ ] **Step 2:** `cd apps/web && bunx vitest run src/features/volantini/lib/flyers.test.ts` → FAIL.
- [ ] **Step 3:** implementa `flyers.ts` → PASS.
- [ ] **Step 4: e2e** (`volantini.spec.ts`):
```ts
test('mostra i volantini trovati con il loro stato')
// '5 trovati, 1 scaricato'; Lidl 'scaricato'; Coop barra 12/40 e Annulla; Conad 'in coda'; Eurospin Scarica; MD Riprova
test('Scansiona chiede una nuova scansione e mostra le categorie non lette') // POST /scan; errore in ambra
test('Scarica tutti mette in coda quelli da scaricare')                      // POST /flyers/download { ids: [id di Eurospin] }
test('segue lo scaricamento fino a scaricato')                               // flyers: [Coop 1/3, Coop scaricato] → 'scaricato' (timeout 10 s)
test('Annulla un volantino in scaricamento')                                 // POST /flyers/cancel { id: Coop }
test('coda ferma: mostra il motivo e Riprendi')
// queue { stopped, reason: 'Ollama non è avviato: lancia `bun run dev`' } → Riprendi → POST /queue/resume
test('in pausa per la memoria lo dice')                                      // 'In pausa: servono 8 GB di memoria libera, ora 5'
test('Risorse: scegliere Basso lo salva')                                    // parte da Medio → PUT /queue/level { level: 'low' }
```
- [ ] **Step 5:** `cd apps/web && bun run build && bunx playwright test e2e/volantini.spec.ts` → FAIL (i nuovi).
- [ ] **Step 6:** implementa `useFlyers`, `FlyersPanel`, provider, `PresetSummary`, `ResultsView` e il mock → PASS, anche i test di prima.
- [ ] **Step 7:** `bun run typecheck` → ok. **Commit** `feat(volantini): pannello dei volantini vicini con Scansiona, Scarica e stato della coda`

### Task 10: sito — ricerca locale, "pag. N", ricerca che si ripete

**Files:**
- Rewrite: `apps/web/src/features/volantini/lib/search.ts`, `lib/search.test.ts`, `lib/useSearch.ts`
- Delete: `apps/web/src/features/volantini/lib/api.ts` (`searchUrl`, `cancelSearch`) e `lib/api.test.ts`
- Modify: `lib/useVolantini.tsx`, `lib/searchBlocker.ts`, `lib/searchBlocker.test.ts`, `components/ResultsView.tsx`, `components/ResultsByProduct.tsx`, `components/ShoppingListView.tsx`, `components/PresetSummary.tsx`
- Modify: `packages/dc/src/model/types.ts` (via `ScrapeMessage` e `ScrapeRequest.searchId`)
- Modify: `apps/web/e2e/volantini-mock.ts`, `apps/web/e2e/volantini.spec.ts`

**Interfaces:**
```ts
// lib/search.ts
export type SearchPhase = 'idle' | 'running' | 'done' | 'failed';
export interface SearchState { phase: SearchPhase; flyers: Flyer[]; notDownloaded: number; error: string | null }
export const IDLE: SearchState;
// lib/useSearch.ts
export function useSearch(client: ApiClient): SearchState & {
  /** Cambia a ogni ricerca nuova e a ogni reset, non quando la ricerca si ripete da sola. */
  id: number;
  start(
    request: { place: Place; retailers: Flyer[]; products: ProductQuery[] },
    opts?: { repeat?: boolean },
  ): Promise<void>;
  reset(): void;
};
// lib/searchBlocker.ts
export function searchBlocker(active, catalog, downloaded: number | null): string | null;
// dopo i controlli di oggi: downloaded === 0 → 'Nessun volantino scaricato: premi Scansiona, poi Scarica'
```
Vale solo la risposta all'ultima richiesta: una risposta vecchia che arriva tardi non cambia lo stato.

**Ripetizione automatica** (nel provider):
- la chiave è l'insieme degli id `downloaded` in `flyers.data`, ordinati e uniti;
- quando la chiave cambia rispetto a prima, ma non al primo caricamento, e `search.phase === 'done'`, parte `start(request, { repeat: true })`;
- `repeat` non cambia `id`: le spunte "nei risultati" e il filtro restano.

**Testi di `ResultsView`:**
- idle: "Premi Cerca per cercare nei volantini scaricati.";
- running: spinner e "Ricerca in corso…";
- failed: "La ricerca non è riuscita: ${error}";
- done, con n volantini cercati:
  - con righe: `Cercato in ${n} volantin${o|i} scaricat${o|i}.`;
  - senza righe e n > 0: `Nessun prodotto trovato in ${n} volantin${o|i}.`;
  - n = 0: "Nessun volantino scaricato di queste insegne vicino alla località scelta.";
- se `notDownloaded > 0`, un avviso in ambra: `${k} volantin${o|i} non ancora scaricat${o|i}.`

**`PresetSummary`:**
- sotto **Cerca** compare `cerca nei ${n} volantini scaricati`;
- sparisce il pulsante Annulla della ricerca;
- spariscono i messaggi `unread`.

**"pag. N":**
- le righe di `ResultsView` portano `page` (`RowData.page`);
- in `ResultsByProduct` e in `ShoppingListView`, accanto al prodotto, c'è il link `pag. ${page}`:
  - porta a `flyerPageUrl(flyerUrl, page)`;
  - ha `target="_blank"` e `rel="noopener noreferrer"`;
  - compare solo se ci sono `page` e `flyerUrl`;
- quando un prodotto si aggiunge alla lista, `page` si salva.

**Mock:**
- `POST /search` risponde in JSON (`search?: SearchResult | SearchResult[]`, in sequenza come `flyers`);
- spariscono `/search/cancel` e l'NDJSON.

- [ ] **Step 1: test unitari:**
  - `searchBlocker.test.ts`: con 0 scaricati compare il messaggio; con `null` non c'è nessun blocco in più;
  - `search.test.ts`: riscritto sul nuovo stato.
- [ ] **Step 2: e2e** (`volantini.spec.ts`; adegua "cerca e mostra i risultati per prodotto"):
```ts
test('cerca nei volantini scaricati e mostra i risultati per prodotto') // riepilogo come oggi; 'Cercato in 2 volantini scaricati.'
test('ogni prodotto ha "pag. N" che apre il volantino a quella pagina')  // href contiene 'flyerPage=12', target _blank
test('dice quanti volantini non sono ancora scaricati')                  // '2 volantini non ancora scaricati.'
test('senza volantini scaricati Cerca è spento e dice perché')
test('quando un volantino finisce di scaricarsi la ricerca si ripete da sola')
// flyers: [Coop in scaricamento, Coop scaricato]; search: [1 volantino, 2 volantini]
// → compare il prodotto della Coop senza premere Cerca; il filtro scritto resta
test('aggiunge un prodotto alla lista della spesa') // come oggi; in più il PUT ha page e nella lista c'è 'pag. 12'
```
- [ ] **Step 3:** `cd apps/web && bun run build && bunx playwright test e2e/volantini.spec.ts` → FAIL (i nuovi). `bunx vitest run src/features/volantini` → FAIL (`searchBlocker`, `search`).
- [ ] **Step 4:** implementa. Togli `ScrapeMessage`, `searchId` e tutto quello che resta della ricerca in flusso; `grep -rn "ndjson\|ScrapeMessage\|searchId\|cancelSearch\|lineSplitter" apps packages services --include=*.ts --include=*.tsx` non deve trovare niente.
- [ ] **Step 5:** rilancia → PASS; `bun run typecheck` → ok.
- [ ] **Step 6: commit** `feat(volantini): ricerca locale nel sito, "pag. N" su risultati e lista, ricerca ripetuta a fine scaricamento`

### Task 11: documentazione, controllo finale e prova vera

**Files:**
- Modify: `README.md` e `CLAUDE.md`. Cosa scrivere:
  - Volantini: Scansiona → Scarica → Cerca;
  - Ollama sta in `.ollama/`, lo prepara `dev:bootstrap` e lo avvia `bun run dev`; c'è `OLLAMA_URL`;
  - i livelli di risorse Basso, Medio e Alto e cosa cambiano; sotto la soglia di memoria del livello la coda si mette in pausa;
  - una pagina richiede circa 20 s;
  - `VOLANTINI_JOBS=off` spegne anche la ripresa della coda all'avvio.

- [ ] **Step 1:** aggiorna i documenti. L'unico percorso personale ammesso è `~/.cache/dvc-extraction-test`.
- [ ] **Step 2:** `bun run check` → verde (biome, typecheck, test, e2e).
- [ ] **Step 3: prova vera, insieme al proprietario.** Con `bun run dev` acceso:
  1. scegli Rimini e un preset con Lidl, poi **Scansiona**: compaiono i volantini;
  2. **Scarica** il volantino più piccolo: le pagine avanzano;
  3. **Annulla** a metà e poi di nuovo **Scarica**: riparte dalla pagina giusta;
  4. a scaricamento finito, **Cerca**: i prodotti hanno "pag. N" e il link apre su dc la pagina giusta.

  Annota quanto richiede ogni pagina.
- [ ] **Step 4: commit** `docs: Volantini con Qwen, Ollama nel progetto`
