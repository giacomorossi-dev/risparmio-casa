# Volantini — design

Data: 2026-12-09 · Stato: implementato

## Obiettivo

La ricerca nei volantini di doveconviene.it ("dc"), che oggi vive nel progetto
separato `dove-conviene-scraper`, diventa una **sotto-app di risparmio-casa**:
"Volantini", su `/volantini`. Si porta **com'è**, con in più il
**salvataggio nel Postgres locale**.

Perché: il proprietario vuole usarla davvero dentro risparmio-casa, accanto alle
altre app, con i dati salvati in un database invece che nel browser, in file e in
memoria. Tutto gira sul suo computer: dal 9 dicembre risparmio-casa è solo
locale (Postgres di `compose.yml`, nessun login, un utente locale unico; vedi
`docs/infra-e-cloud-archiviati.md`).

## Cosa resta uguale (porting com'è)

Tutto quello che `dove-conviene-scraper` fa oggi (vedi il suo `README.md`):

- **Località:** comune, frazione o CAP con suggerimenti da Photon, o dalla
  posizione del dispositivo (reverse geocoding).
- **Insegne:** l'elenco nazionale di dc (circa 950), costruito piano dalle sitemap
  di dc (circa un'ora la prima volta), aggiornato da solo se ha più di 7 giorni o
  con "Aggiorna"; avanzamento visibile nell'app; il vecchio elenco resta finché il
  nuovo non è completo e affidabile (almeno l'80% del vecchio).
- **Ricerca:** insegne + prodotti (con prezzo massimo opzionale) → i volantini
  "nelle vicinanze" delle insegne scelte, letti uno alla volta, con i risultati
  che arrivano man mano (stream NDJSON, avanzamento "x di N"), annullabile.
- **Risultati:** riepilogo con il prezzo più basso per prodotto; riga delle
  copertine per escludere volantini dalla ricerca corrente; risultati raggruppati
  per prodotto cercato, dal più economico, "Le prime 5 + Mostra tutte".
- **Preset:** insegne + prodotti riutilizzabili, pagina Preset, preset attivo.
- **Lista della spesa:** prodotti aggiunti dai risultati col carrello, raggruppati
  per volantino, segnati come acquistati, ordinati per scadenza, filtrati per
  insegna, "Rimuovi acquistati/scaduti".
- **Rispetto per dc:** tutte le richieste a dc passano da un'unica coda, una alla
  volta, con pause, retry e rispetto di `Retry-After`; nessun test tocca il dc
  vero.

## Cosa cambia: il salvataggio

Oggi: preset, lista della spesa, località e preset attivo in `localStorage`;
elenco insegne in `data/retailers.json` (+ `retailers.partial.json` per
riprendere una costruzione); pagine dei volantini in una cache in memoria di
un'ora.

Dopo, nel Postgres (tabelle con prefisso `volantini_`, migrazione Drizzle nuova):

**Dati comuni (non per utente)**

- `volantini_retailers`: l'elenco insegne (slug, nome, logo, categoria, tipo
  negozio/marchio).
- Lo stato della costruzione dell'elenco (data ultimo aggiornamento, in corso,
  avanzamento, errore, e i progressi parziali per riprendere dopo un riavvio):
  sostituisce `retailers.partial.json`. Le regole di oggi restano: un parziale
  più vecchio di 2 giorni riparte da zero; un elenco nuovo sotto l'80% del
  vecchio viene scartato; l'elenco si sostituisce in una sola transazione.
- `volantini_flyers`: un volantino letto, identificato dall'URL della sua pagina
  su dc (il contenuto di un flyerId non cambia). Insegna, nome proprio ("BIS"),
  copertina, scadenza, quando è stato letto, **quando è stato usato l'ultima
  volta** da una ricerca.
- `volantini_flyer_products`: **tutti** i prodotti del volantino (nome, prezzo,
  immagine, ordine), non solo quelli cercati; cancellati in cascata col
  volantino.

**Dati per utente** (legati a `users`, cancellati in cascata; in locale c'è un
solo utente, ma i dati restano legati a `users.id` come nella Dispensa)

- `volantini_presets`: nome, insegne (slug), prodotti (nome + prezzo massimo).
- `volantini_shopping_items`: i campi di oggi di un prodotto in lista (vedi
  `RowData`/`ShoppingItem` in `src/lib/shopping.ts`), aggiunto il, acquistato.
- Impostazioni dell'utente: località scelta e preset attivo.

I dati che il proprietario ha oggi in dove-conviene si portano una volta, con
l'importazione descritta sotto.

**Ricerca con il salvataggio**

- Per ogni volantino della ricerca: se c'è già nel DB si usano i suoi prodotti
  (nessuna richiesta a dc) e si aggiorna "usato l'ultima volta"; altrimenti si
  legge da dc, si salva con tutti i prodotti, poi si filtra per la ricerca.
- Due ricerche che chiedono lo stesso volantino nuovo nello stesso momento lo
  scaricano una volta sola (come fa oggi la cache in memoria), e l'inserimento
  non crea doppioni.
- Gli elenchi "nelle vicinanze" (quali volantini ci sono vicino a una località)
  restano come oggi, non salvati: dipendono dal luogo e dal giorno.

**Pulizia**

- Un volantino (con i suoi prodotti) si cancella **7 giorni dopo l'ultima
  ricerca che l'ha usato**. I volantini scaduti spariscono così da soli: dc non li
  propone più, nessuna ricerca li usa.
- La pulizia gira all'avvio del server locale e poi a intervalli regolari.
- La lista della spesa non dipende dai volantini salvati: tiene i suoi dati (come
  oggi), quindi un volantino cancellato non toglie nulla dalla lista.

## Portare i dati da dove-conviene

Il proprietario porta in Volantini **tutto** quello che ha oggi in
dove-conviene, una volta sola, senza rifare nulla a mano.

**Cosa si porta**

- Dal browser (`localStorage` di http://localhost:5180): preset
  (`dove-conviene:presets`), preset attivo (`dove-conviene:active-preset`),
  lista della spesa (`dove-conviene:shopping-list`, o le vecchie liste nominate
  `dove-conviene:lists` se la lista non c'è) e località
  (`dove-conviene:place`).
- Dal server: l'elenco insegne (`data/retailers.json`), con uno script che lo
  carica nel DB; così non serve l'ora della prima costruzione. Va caricato
  **prima** dei dati del browser, perché i preset vecchi nominano le insegne per
  nome e servono gli slug.
- Non si porta altro: le pagine dei volantini stanno solo in memoria e si
  rileggono alla prima ricerca.

**Regola:** dopo l'importazione Volantini mostra **gli stessi** preset, preset
attivo, lista e località che dove-conviene mostra oggi all'avvio. Quindi i dati
passano dalle stesse funzioni di lettura di dove-conviene, comprese le
conversioni dei formati vecchi: `parsePresets` (con `migratePreset`),
`resolveLegacyRetailers` con l'elenco insegne del DB, `initialShoppingList`,
e per la località `parsePlace`, poi la località del preset attivo dei formati
vecchi (`loadLegacyActivePlace`). Non si inventano regole nuove.

**Come (pagina `/volantini/importa`)**

1. La pagina mostra un comando da copiare (con pulsante "Copia") e dice di
   incollarlo nella console del browser con dove-conviene aperto. Il comando
   mette negli appunti i valori grezzi delle chiavi `dove-conviene:*`:
   ```js
   copy(JSON.stringify(Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith('dove-conviene:')))))
   ```
   Il browser non permette a Volantini (un altro indirizzo) di leggerli da sé.
2. Il proprietario incolla nella pagina. Prima di salvare, la pagina mostra il
   riepilogo: quanti preset (con i nomi), quale è attivo, quanti prodotti in
   lista, quale località. Se un'insegna di un preset vecchio non si riconosce,
   il riepilogo lo dice: niente si perde in silenzio.
3. "Importa" salva tutto in una transazione.

- Si importa solo in un Volantini **vuoto** (nessun preset, nessun prodotto in
  lista, nessuna località salvata); altrimenti la pagina spiega perché non si
  può. Così non servono regole per fondere due raccolte di dati.
- La pagina si raggiunge dal Volantini vuoto ("Hai già usato dove-conviene?
  Porta qui i tuoi dati") e resta all'indirizzo `/volantini/importa`.
- Testo incollato illeggibile o senza chiavi `dove-conviene:*`: messaggio
  chiaro, niente salvato.

## Approcci considerati

1. **Dentro l'API di risparmio-casa (scelto).** Il codice che parla con dc
   (coda, sessione posizionata, elenco nelle vicinanze, lettura volantini,
   costruzione elenco insegne, Photon) diventa un pacchetto a sé,
   `packages/dc`, senza dipendenze da Hono né dal DB. Le route stanno in
   `services/api/src/modules/volantini/`, come la Dispensa. I lavori in
   background (costruzione/aggiornamento elenco, pulizia) partono **solo** dal
   server locale (`services/api/src/dev.ts`), mai da `createApp()`, che usano
   anche lo script che genera l'OpenAPI e i test.
   Pro: un solo server, stessi DB, utente e client tipizzato della Dispensa.
   Contro: il giorno che si andrà online, la lettura di dc non potrà stare in una
   Lambda (lavori di un'ora, coda unica, IP); il confine `packages/dc` rende lo
   spostamento economico.
2. **Servizio locale separato** (`services/volantini`, processo e porta suoi).
   Più vicino a un futuro deploy, ma oggi vuol dire due server da avviare, due
   configurazioni CORS e il sito che parla con due backend. Scartato:
   per ora niente infrastruttura.
3. **Copiare il server Express/Bun così com'è** nel monorepo. Meno riscrittura,
   ma due stack server (Express+Bun accanto a Hono+Node) e niente login, DB o
   client tipizzato in comune, che servono comunque per preset e lista nel DB.
   Scartato.

Scelta dell'implementatore (il proprietario ha lasciato a lui il come).

## Decisioni

Del proprietario:

- Si porta in risparmio-casa come sotto-app separata.
- Si porta com'è, più il salvataggio in locale. La lettura delle pagine con Qwen
  viene dopo.
- Offline: niente infrastruttura né cloud. Il 9 dicembre da risparmio-casa sono
  stati tolti anche deploy, Clerk e Google Analytics: Volantini non può finire
  online per sbaglio.
- Il riepilogo di salvataggio, pulizia e nome qui sopra è stato approvato
  ("va bene, procedi").
- Si portano preset, lista, località e il resto dei dati di dove-conviene
  ("porta i preset, la lista, le località ecc.", 9 dicembre).
- risparmio-casa è una suite **totalmente offline**, senza alcun segno di
  deploy.

Dell'implementatore (proposte approvate nel riepilogo, o scelte qui):

- Nome "Volantini", route `/volantini`.
- Pulizia contata dall'ultimo uso (il proprietario aveva detto "una settimana
  dopo la richiesta").
- Si salvano tutti i prodotti di un volantino, non solo quelli cercati.
- Nessun login: tutte le route `/api/volantini/*` passano da `localUser()`, come
  la Dispensa, e leggono `c.get('userId')`.
- In `APPS`: `tier: 'premium'`, come la Dispensa (dati personali salvati).
- Tema `.theme-volantini` con un accento suo, distinto da teal (Quale
  conviene), ambra (Dispensa) e viola (Utilità): rosso corallo.
- Pagine: `/volantini` (località, ricerca e risultati), `/volantini/preset`,
  `/volantini/lista`. La località passa dalla topbar di dove-conviene
  all'intestazione della pagina, perché header e footer sono quelli del sito.
- I componenti si rifanno con `@rc/ui`, stesse disposizioni e comportamenti di
  oggi. I primitivi che mancano (accordion, badge, dropdown-menu, empty, item,
  popover, spinner) si aggiungono con la CLI shadcn, variante Base UI, ciascuno
  col suo wrapper (regole in `CLAUDE.md`).
- L'importazione dei dati del browser passa da una pagina (non da uno script):
  il proprietario incolla e vede il riepilogo prima di salvare. L'elenco
  insegne invece si carica con uno script, perché è un file sul disco.
- Sicurezza locale, come in dove-conviene, e senza login è l'unica protezione:
  le richieste che fanno partire letture da dc accettano solo il sito (CORS +
  controllo `sec-fetch-site` sulle scritture); il server locale ascolta su
  `127.0.0.1` salvo `API_HOST` impostato.
- Annullamento: su Node la disconnessione del client si vede, e si usa; in più
  resta l'annulla esplicito (`searchId`), mandato con `fetch` `keepalive`
  all'uscita dalla pagina (`sendBeacon` con JSON verso un'altra origine non
  passa la CORS). Serve un test che un client **connesso** riceva tutto lo
  stream.
- Lo stato della ricerca vive nel layout di `/volantini`: risultati e ricerca in
  corso sopravvivono al passaggio tra le pagine, come oggi.
- Un volantino letto senza prodotti non si salva (potrebbe essere un errore di
  lettura; si riprova dopo un'ora (o dopo un riavvio), come in dove-conviene).
- I lavori in background si spengono negli e2e (variabile d'ambiente letta da
  `dev.ts`), così un e2e non fa mai partire letture da dc.
- I test che usano il DB girano su un database a parte (per esempio
  `risparmiocasa_test` nello stesso container): le tabelle comuni (insegne,
  volantini) toccherebbero altrimenti i dati veri.
- L'elenco insegne importato da dove-conviene tiene la sua data vera: se ha più
  di 7 giorni, al primo avvio parte l'aggiornamento, come da regole. Il server
  di dove-conviene e l'API di risparmio-casa non vanno tenuti accesi insieme
  durante il passaggio: sarebbero due code verso dc.
- `dove-conviene-scraper` non si tocca: resta com'è finché Volantini non
  funziona.
- Test: si portano i test esistenti (da `bun test` a vitest). I test che usano il
  DB seguono lo schema di `modules/dispensa/router.test.ts` (Postgres vero,
  saltati senza `DATABASE_URL`). E2E opt-in come la Dispensa, con la ricerca
  simulata a livello di rete del browser: mai il dc vero.

## Fuori

- Lettura delle pagine con Qwen (dopo, vedi la decisione del 15/10 in
  dove-conviene).
- Qualsiasi deploy o servizio online.
- Collegamenti con la Dispensa (per esempio prezzi dei volantini nelle opzioni
  d'acquisto).
- Dismissione di `dove-conviene-scraper`.

## Lasciato all'implementatore

- Forma esatta delle tabelle, nomi delle colonne e della migrazione.
- Forma delle route e dei payload (JSON tipizzato via zod-openapi; lo stream di
  ricerca si legge con `fetch` + divisione per righe, non con `openapi-fetch`).
- Frequenza della pulizia.
- Come portare la logica dell'elenco insegne dai file al DB mantenendo le regole
  sopra.
- Sostituire `Bun.gunzipSync` (unica API Bun-specifica) con `node:zlib`.
- Dettagli dei componenti, purché disposizione e comportamento restino quelli di
  oggi.
