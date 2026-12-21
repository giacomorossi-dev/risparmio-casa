# CLAUDE.md

Convenzioni di progetto per `risparmiocasa.app`. Vedi `README.md` per setup e architettura.

## Toolchain

- **Node 26** (`.nvmrc`, `engines >=26`) e **Bun 1.4** (`packageManager`). L'API gira su Node (non Bun: vedi la ricerca in streaming), in sviluppo con `node --watch src/dev.ts`: Node esegue il TypeScript da solo, niente `tsx`. Quindi solo sintassi TS cancellabile (niente `enum`, `namespace`, parameter properties) in `services/api` e nei pacchetti che importa.
- **Comandi locali**: `bun run check` = lint + typecheck + test + build + e2e (non c'è CI: lo lancia l'hook `.githooks/pre-push`, che `bun install` attiva con `core.hooksPath`); `bun run db:backup` / `db:restore` per il DB di sviluppo, che ha i dati veri (copie in `backups/`, gitignorata); `dev:bootstrap` avvia anche Postgres e crea il DB di test.
- **TypeScript 7** (compilatore nativo) è il `typescript` di tutti i workspace; il typecheck è `tsc --noEmit`. Unica eccezione `packages/api-client`, che tiene `typescript` **6**: `openapi-typescript`, che genera `schema.gen.ts`, usa l'API JavaScript di TypeScript, che TS 7 non ha ancora. Con il linker isolato di Bun (il default per i workspace) `openapi-typescript` vede la 6 e il resto la 7; il typecheck di `api-client` usa comunque la 7 della radice (`node ../../node_modules/typescript/bin/tsc`). Non portare `api-client` a TS 7 finché `openapi-typescript` non lo supporta. TS 7 non ha `tsserver`: l'editor usa il TypeScript che ha incorporato.
- **`routeTree.gen.ts`** lo scrive solo il plugin Vite di TanStack Start (`bun dev`, `bun run build`), che ci aggiunge la registrazione dei tipi di Start. Niente CLI `tsr`: generava lo stesso file in un altro formato e senza quella parte. Dopo aver aggiunto una route, avvia `bun dev` o `bun run build` prima del typecheck.
- **Test del web** con `apps/web/vitest.config.ts`, separato da `vite.config.ts`: con Vitest 5 i plugin di Start e Nitro impediscono di caricare le dipendenze esterne.

## UI — shadcn/ui (Base UI) + wrapper components

In `packages/ui` (`@rc/ui`) usiamo shadcn/ui variante **Base UI** (preset `base-nova`, `style: "base-nova"` in `components.json`) su **`@base-ui/react`, NON Radix**, **più un wrapper sottile per ogni componente**. Aggiungere componenti con la CLI: `shadcn add <x>` (variante base, non radix).

> Polimorfismo: si usa il pattern Base UI `render` (es. `<Button render={<a href="/x" />} nativeButton={false}>…</Button>`), **non** `asChild`/`Slot` di Radix. Quando `render` cambia l'elemento in un non-button (`<a>`, `Link`), aggiungere `nativeButton={false}`.

> Setup CSS (in `src/styles/globals.css`): `@import "shadcn/tailwind.css"` (infra: keyframes + custom-variant `data-*`), il set token completo (`:root`/`.dark` + `@theme inline`), e `@source "../components/**/*.{ts,tsx}"` — necessario perché Tailwind v4 salta `node_modules` e `@rc/ui` è symlinkato lì (senza, le utility usate solo nei primitivi non vengono generate). I primitivi in `components/ui/**` sono esclusi da `useTailwindSortedClasses`/`organizeImports` per restare fedeli al registry.

```
packages/ui/src/components/
  ui/            # primitivi shadcn (rigenerabili dalla CLI shadcn)
    button.tsx
    card.tsx
  button.tsx     # wrapper -> export ... from './ui/button.tsx'
  card.tsx       # wrapper -> export ... from './ui/card.tsx'
```

Regole:

- I primitivi shadcn vivono in `components/ui/`. `components.json` ha `aliases.ui = "@rc/ui/components/ui"`, quindi `shadcn add <x>` li mette lì.
- Per **ogni** primitivo deve esistere il wrapper corrispondente in `components/<nome>.tsx`. Il wrapper è un re-export sottile (stessa identica API, nessun comportamento aggiunto): esporta il componente, le sue `*Variants` e il tipo delle props.
- Le app importano **sempre** dal wrapper (`@rc/ui/components/button`), **mai** dal primitivo (`@rc/ui/components/ui/button`).

Perché: disaccoppia il codice applicativo da shadcn, così i primitivi si possono rigenerare/aggiornare senza toccare i consumer, e resta un unico punto dove aggiungere eventuali default di progetto.

Quando aggiungi un componente shadcn (finisce in `components/ui/`), crea **subito** anche il wrapper in `components/`. Nessun primitivo senza il suo wrapper.

## Theming per sotto-app

L'app è un contenitore di sotto-app, ognuna con un **tema** (accento) diverso così l'utente capisce dove si trova. I temi sono classi CSS in `packages/ui/src/styles/themes.css` (`.theme-site`, `.theme-quale-conviene`, `.theme-dispensa`, `.theme-utilita`) che **sovrascrivono solo i token di accento** (`--primary(+fg)`, `--accent(+fg)`, `--ring`, `--radius`). Lo **sfondo è uniforme** tra tutte le app: `--background`/`--card`/`--popover` (come foreground/muted/border/ecc.) restano da `:root`/`.dark` — cambia solo l'accento (pulsanti, hero, icone), non il colore di pagina.

- **Fonte unica**: `apps/web/src/apps.ts` (`APPS` + `themeForPath`). Home, footer e theme-resolver leggono da qui — non duplicare l'elenco delle app altrove.
- **Applicazione**: `apps/web/src/routes/__root.tsx` legge il pathname (`useRouterState`) e mette `theme-<key>` sul wrapper dello shell. Le custom property si risolvono per **prossimità DOM**, quindi il tema sul `<div>` vince sui token di `:root`; in dark mode valgono le regole `.dark .theme-*`.
- I temi sono pure classi: qualsiasi sottoalbero può adottarne uno (es. le card della home e la route `/design` mostrano i temi affiancati).
- Aggiungere una sotto-app = voce in `APPS` + classe `.theme-<slug>` in `themes.css` + route + chiavi i18n `subapps.<slug>.*`.
- Mascotte: per ora placeholder (icona lucide in `MascotSlot`); illustrazioni vere più avanti.

## Sotto-app "Quale conviene"

Portata da un repo standalone in `apps/web/src/features/quale-conviene/` (logica `lib/*` + dati `data/categories.ts`, 100% client-side, persistenza `localStorage` `qc:*`, test golden `lib/*.test.ts`) e route `apps/web/src/routes/quale-conviene/{route,index,$category,confronta}.tsx`.

- I componenti portati importano da un layer compat `features/quale-conviene/components/app/*` che rimappa su `@rc/ui` (il `Button` adatta `asChild`→`render` di Base UI). Le utility "brand" originali (gradient/glass/Poppins) sono de-brandizzate sul tema teal.
- I dir portati (`features/quale-conviene/**`, `routes/quale-conviene/**`) hanno un override in `biome.json` che spegne solo le regole **stilistiche** non adatte al codice portato (`noNonNullAssertion`, `noExcessiveCognitiveComplexity`, `noUselessFragments`, `useSemanticElements`, `useTailwindSortedClasses`). Le regole di **correttezza** `useExhaustiveDependencies` e `noArrayIndexKey` restano **attive**: le key per indice sopravvissute sono solo su liste di sola lettura/statiche e annotate con `biome-ignore` motivati; le righe del `Comparator` usano key stabili (`rowKeys` ref) perché `EntryForm` ha stato locale. I primitivi shadcn in `packages/ui/src/components/ui/**` hanno il linter disattivato.
- `exactOptionalPropertyTypes` è **attivo** a livello repo: i campi opzionali realmente assegnabili a `undefined` sono tipizzati `?: T | undefined`.
- I titoli delle pagine usano `APP_NAME` di `lib/brand.ts`. Niente SEO (vedi "Site-wide").

### Decisioni accettate (porting)
- **i18n**: copy/FAQ/guide delle categorie restano **inline in italiano** in `data/categories.ts` (~2 k righe). Non migrate a `@rc/i18n`: l'app è IT-only e la mole non giustifica la traduzione; le stringhe di shell (header/footer) usano invece `@rc/i18n`.
- **Test**: la matematica (contratto) è coperta dai test golden `lib/*.test.ts` (35). I percorsi utente (home/ricerca, categoria, share `?d=`, wizard) sono coperti da una suite **e2e Playwright** in `apps/web/e2e/` (`playwright.config.ts`, script `test:e2e` → task turbo) che gira contro il **build SSR di produzione**, senza alcun secret.
- **PWA**: `icon.svg`/`manifest.json` usano un'icona **placeholder**; le icone PNG di brand (192/512, maskable) vanno generate quando il brand è definito.

## Sotto-app "Volantini"

Ricerca nei volantini di doveconviene.it ("dc"), portata da `dove-conviene-scraper`. Solo locale, dati nel Postgres (tabelle `volantini_*`). Design: `docs/superpowers/specs/2026-12-09-volantini-design.md` e, per la lettura dei volantini con il modello locale, `docs/superpowers/specs/2026-12-12-volantini-qwen-design.md`.

- `packages/dc` (`@rc/dc`): client di dc, con due export. `@rc/dc/model` = tipi e logica pura (usabile dal browser); `@rc/dc/server` = client HTTP, coda unica, Photon. Niente API Bun (`gunzipSync` di `node:zlib`).
- API: `services/api/src/modules/volantini/` (`router`, `catalog-store`, `flyer-store`, `download-store`, `download-queue`, `user-data`, `jobs`, `deps`, `schemas`). Route `/api/volantini/*` per-utente: leggono `c.get('userId')`. Scritture `sec-fetch-site: cross-site` → 403; l'API ascolta su `127.0.0.1` salvo `API_HOST`.
- `packages/reader` (`@rc/reader`): legge le pagine dei volantini (immagini → righe di prodotti). `services/ollama` (`@rc/ollama`): avvio di Ollama (setup e serve); il client di Ollama (`readPage`, `ollamaReady`, `loadedModelBytes`, `unloadModel`) è in `@rc/reader`. Flusso: Scansiona (volantini senza prodotti) → Scarica / Scarica tutti (`download-queue`, un volantino alla volta, pagina per pagina con modello `qwen3-vl:4b-instruct`, ~18–20 s a pagina) → Cerca in locale senza IA (prodotti con "pag. N").
- Ollama sta in `.ollama/` (fuori da git), preparato da `dev:bootstrap` (copia da `~/.cache/dvc-extraction-test`), avviato da `bun run dev` con `nice -n 10`; l'API lo trova su `OLLAMA_URL` (predefinito `http://127.0.0.1:4102`, non la 11434 standard: le porte del progetto stanno nel blocco 41xx; lo stesso URL decide dove ascolta l'Ollama del progetto). `serve.ts` esce sempre con 0 (turbo senza `--continue` fermerebbe anche API e sito): se Ollama muore lo riavvia dopo 2 s, 10 s, 30 s, poi 30 s, e alla 5ª morte di fila entro 2 minuti dall'avvio smette; scope di systemd con `OOMPolicy=continue` (un runner ucciso per memoria non ferma il server), senza `systemd-run` funzionante parte con `nice` diretto.
- Livelli di risorse Basso/Medio/Alto: pausa dopo ogni pagina 1× / 0,5× / nessuna la durata della pagina; memoria libera richiesta 12 / 8 / 8 GB, contata come `MemAvailable` più la memoria del nostro modello se Ollama l'ha già caricato (`/api/ps`); Basso libera il modello quando la coda si svuota. Sotto la soglia del livello la coda si mette in pausa e riprende da sola.
- Solo spesa: la risposta del modello comincia con `SPESA` / `ALTRO` / `NESSUNO` (`parseReply` in `@rc/reader`; senza una prima riga leggibile vale spesa; parola sul contesto seguita da `NESSUNO` = pagina senza prodotti). La riga che lo chiede sta **in testa** a `PAGE_PROMPT`: in fondo il modello scrive quasi sempre SPESA; ogni modifica di `PAGE_PROMPT` va ripassata col banco di prova (esito nel design). Con la spunta "Leggi solo i volantini della spesa" (`volantini_download_settings.only_groceries`, accesa di partenza, riletta a ogni pagina) `readPage` legge la risposta in flusso e su `ALTRO` interrompe la richiesta; la pagina si salva senza prodotti e dopo 2 `ALTRO` di fila **prima di qualunque pagina `SPESA`** (le `NESSUNO` non contano; alla ripresa, prodotti già salvati valgono come spesa), se resta qualcosa da leggere, il volantino resta `downloaded` con `skipped_from_page`. "Leggi comunque" (`read_all`) lo rimette in coda da pagina 1 senza controllo; Annulla durante la rilettura lo riporta a saltato. Design: `docs/superpowers/specs/2026-12-19-volantini-solo-spesa-design.md`.
- Coda ferma (`stopped`): Ollama non raggiungibile (si chiede prima di prendere ogni volantino; al primo giro del processo lo si aspetta fino a 30 s) oppure lavori spenti all'avvio con qualcosa in coda. I volantini restano in coda; Riprendi o Scarica la fanno ripartire.
- Tutte le richieste a dc passano da un'unica coda (una alla volta, pause, retry, `Retry-After`). Un volantino si cancella 7 giorni dopo la scadenza (senza scadenza, 7 giorni dopo l'ultima scansione).
- I lavori in background (aggiornamento elenco insegne, pulizia volantini, ricerca automatica) partono **solo** da `services/api/src/dev.ts`, mai da `createApp()`; `VOLANTINI_JOBS=off` li spegne, e spegne anche la ripresa della coda all'avvio (lo fa `playwright.config.ts`): `dev.ts` chiama allora `queue.hold()`, che rimette in coda un volantino rimasto in scaricamento da un riavvio e, se c'è qualcosa in coda, lascia la coda ferma finché non si preme Riprendi. Mai avviare l'API con i lavori accesi senza volerlo: l'elenco insegne richiede un'ora di richieste a dc.
- Web: una pagina sola, `/volantini`, con le schede Offerte / Volantini / Lista della spesa / Acquisti (`?scheda=volantini|lista|acquisti`; `/volantini/preset` e `/volantini/lista` rimandano lì) più `/volantini/importa`. Codice in `apps/web/src/features/volantini/` (`offerte/`, `volantini/`, `lista/`, `acquisti/`, `components/`, `lib/`), tema `.theme-volantini` (rosso volantino) e `volantini.css` (Barlow Condensed per i titoli, scontrino, ventaglio). La scheda Volantini mostra i volantini delle insegne di **tutti** i preset (la coda li legge tutti); le Offerte cercano nel preset attivo, da sole, 250 ms dopo l'ultima modifica. Aprire Volantini non deve scrivere nulla finché lo stato non è caricato.
- Ricerca automatica (`auto-scan.ts`, stato in `volantini_auto_scan`, una riga): per la località salvata e le insegne di **tutti** i preset cerca i volantini su dc e mette in coda i nuovi e quelli in errore. Gira dopo ogni mezzanotte di Roma (un controllo all'avvio e poi ogni 5 minuti confronta l'ultima esecuzione con l'ultima mezzanotte: regge PC spento o sospeso e cambio d'ora); un'esecuzione con errori, anche solo una categoria non letta, si riprova dopo un'ora, al più 4 esecuzioni al giorno (`attempts`), all'avvio come ai controlli. Un volantino annullato a mano (`volantini_flyers.cancelled_at`) non si rimette in coda da solo; "Leggi" toglie il segno. Anche "Cerca volantini nuovi" (`POST /scan`, `scanAndQueue`) mette in coda. `PUT /presets`: un'insegna che nessun preset usa più esce dalla coda (`dequeueRetailers`, quello in lettura finisce), una nuova si cerca subito (`retailersAdded`, solo se la ricerca è accesa). La scheda Volantini mostra l'ultima esecuzione (`GET /auto-scan`, `autoScanText`); mentre una ricerca è in corso o in attesa (`searching` in `PlaceFlyers`) lo dice e continua a rileggere l'elenco, e dopo un cambio dei preset lo rilegge solo a salvataggio finito (`savers.presets.idle`), così vede la ricerca delle insegne nuove. Con `VOLANTINI_JOBS=off` è spenta e lo dice.
- Lista e acquisti: la lista ha uno scontrino per insegna (tutti i suoi volantini). "Ho fatto la spesa" chiude lo scontrino: le voci spuntate "Preso", con quantità e prezzo pagato, diventano acquisti (tabella `volantini_purchases`, `POST /api/volantini/purchases/close`, che in una transazione salva gli acquisti e riscrive la lista), le altre restano finché il volantino è valido. Gli id degli acquisti li sceglie il browser, fissi per tutti i tentativi della stessa finestra, e il server ignora quelli già salvati: riprovare non duplica. La chiusura aspetta che il salvataggio della lista in corso finisca (`saver.idle()`). Voci di volantini scaduti: all'apertura, e al cambio di giorno con la pagina aperta, una **chiusura d'obbligo** per insegna (non si salta; gli acquisti prendono la data di fine del volantino, il resto esce dalla lista); non c'è più "Togli gli scaduti". Una voce che la finestra di chiusura non aveva (aggiunta o scaduta mentre era aperta) resta in lista. Quantità e prezzo hanno i limiti dell'API (`MAX_QUANTITY`, `MAX_PAID_PRICE` in `@rc/dc/model`). La scheda Acquisti raggruppa per giorno e insegna (`shoppingTrips`), con correzione (`PATCH`, solo i campi cambiati) e cancellazione. Nelle Offerte un prodotto già comprato mostra l'ultimo prezzo pagato e la differenza (`lastPurchaseLike`, stessa regola di `isSameProduct` che raggruppa le offerte). Logica pura in `@rc/dc/model` (`purchases.ts`).
- Regole di ricerca (un prodotto del preset = una regola, `ProductQuery { name, expression?, maxPrice? }`): sintassi in `@rc/dc/model` (`rules.ts`, con test): spazio = e, `or` = oppure, `-parola`/`-"frase"` esclude (vale per tutta la regola), `"frase"` = parole di fila; inizio di parola, senza maiuscole né accenti. Senza `expression` vale il nome. La stessa logica gira nell'API (`filterProducts`) e nell'anteprima dell'editor.
- Test: quelli col DB (Volantini, Dispensa, utente locale) girano su `risparmiocasa_test` (`TEST_DATABASE_URL`, creato da `bun run db:test`; senza si saltano). `services/api/vitest.config.ts` la legge anche dal `.env` della radice e ci fa puntare pure `DATABASE_URL`: nessun test tocca il DB di sviluppo. Un test nuovo col DB usa `describeWithTestDb` e `testDb()` di `src/test/db.ts`. **Nessun test tocca dc, Photon o Ollama**: dipendenze finte iniettate (`deps.ts`). E2e (`apps/web/e2e/volantini*.ts`) con l'API interamente mockata nel browser, non opt-in.

## Libreria di calcolo (utilità)

Logica delle utility in `apps/web/src/lib/calc/` — **funzioni pure** raggruppate per dominio (`units`, `kitchen`, `money`, `energy`, `home`, `math`) + tabelle dati statiche (`data.ts`) e barrel `index.ts`. Disaccoppiata dalla UI e **riusabile da tutte le sotto-app**: si importa da `../lib/calc`. Ogni funzione ha test golden colocati `*.test.ts` (vitest).

**App Utilità** (`features/utilita/` + `routes/utilita/`): ogni tool è una **pagina** `/utilita/$slug`. Separazione netta per non appesantire il bundle:
- `catalog.tsx` = metadati **leggeri** (slug/nome/descrizione/keyword/icona/sezione/`estimate`), eager: alimenta landing, ricerca, loader/head.
- `lazy.tsx` = mappa slug → componente interattivo in `React.lazy` → il codice dei tool sta in chunk per-dominio, **non** nel chunk principale/landing.
- `components/*` = widget "headless" (`ToolBody` + campi da `kit.tsx`), senza titolo/icona (vengono dal catalog).
- `usePinned.ts` = pin in localStorage (unico punto da spostare sul DB).
- Tool con `estimate: true` mostrano un avviso "risultato indicativo". e2e in `e2e/utilita.spec.ts`.

## Site-wide
- **Niente login, utente locale unico**: l'app gira solo in locale. Ogni richiesta all'API è dell'utente locale (`localUser()` in `services/api/src/lib/user.ts`, `getOrCreateLocalUser` in `@rc/db`); le route per-utente leggono `c.get('userId')` (`users.id`). Infrastruttura e servizi cloud (SST/AWS, Clerk, GA4, banner cookie, Neon, Sentry) sono stati tolti il 2026-12-09, la CI di GitHub Actions e MailHog il 2026-12-10: com'erano è in `docs/infra-e-cloud-archiviati.md`. Non c'è CI: i controlli si lanciano in locale.
- **Dark mode**: `ThemeToggle` (chiave `rc:theme`) nell'`Header` + bootstrap pre-hydration in `__root`.
- **Impostazioni** (`/impostazioni`, ingranaggio nell'`Header`, tema del sito): impostazioni generali salvate nel DB tramite l'API. Per ora solo Volantini: "Leggi solo i volantini della spesa" (`GET`/`PUT /api/volantini/queue/groceries`), il livello di risorse Basso/Medio/Alto (`GET`/`PUT /api/volantini/queue/level`) e il link per importare i dati di dove-conviene.
- **Niente parti da sito pubblico** (tolte il 2026-12-10, com'erano è in `docs/infra-e-cloud-archiviati.md`): niente SEO (sitemap, robots, canonical, `description`, Open Graph, JSON-LD, `noindex`), niente pagine contatti/privacy/termini/cookie, niente service worker. Le pagine hanno solo il `title`.
- **Manifest**: `public/manifest.json` + `icon.svg` (placeholder).
