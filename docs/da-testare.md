# Da testare

Cosa è cambiato senza scrivere né lanciare i test (unitari ed end-to-end), e cosa controllare.

Durante il lavoro girano solo lint e typecheck. I test si scrivono e si lanciano a blocchi:
nei momenti morti, o prima di unire su main. Il pre-push lancia `bun run check`, test
compresi, quindi l'unione aspetta il blocco che li rimette a posto. Fatto un blocco, le sue
voci si tolgono da qui.

Come si lanciano: unitari `cd apps/web && bunx vitest run <file>`; e2e
`cd apps/web && bun run build && bunx playwright test e2e/<spec> --reporter=line` (tutti:
`bunx playwright test`); tutto insieme `bun run check` dalla radice.

## Dispensa: la pagina in una colonna (ramo `feat/dispensa-voci-varianti`, 2026-12-29)

Cosa è cambiato:

- Una scheda per categoria, nel colore della categoria: icona, nome, «N prodotti · N ti servono».
- Una riga per prodotto (`group-row`): foto, nome, «ti serve!», sotto le marche («Svelto · 3
  Litro», «2 marche: Svelto, Dexal», «Nessuna marca»). A destra il livello in una pillola
  («Medio») e il totale («5 pezzi · 4,5 litri»), oppure, a occhio, il menu del livello. Poi
  il ⋯ del prodotto e la freccia «Mostra marche e prezzi di X» (`aria-expanded`).
- Le marche (`product-row`) ci sono **solo con la freccia aperta**. Con una marca sola, −1/+1
  stanno nella riga del prodotto, non in quella della marca. «Carico…» sta nel ⋯ della marca.
  «Aggiungi una marca» sta in fondo alle marche aperte, e anche nel ⋯ del prodotto.
- Sopra: la ricerca «Cerca un prodotto» e «Mostra: Tutti · Ti servono N · Da controllare N».
  «Da controllare» non sta più sempre in pagina: prende il posto delle categorie.
- Non c'è più la tabella a colonne da `lg` (Foto, Prodotto, Qualità, Confezione…), né le
  righe compatte per il telefono: la colonna è una sola per tutte le misure.

Test da adattare (la corsa del 2026-12-29 si è fermata a metà, prima di `dispensa-voci` e
`volantini`):

- `dispensa-foto.spec.ts` (17 falliti): cerca la foto dentro `product-row`. Prima va aperta la
  freccia del prodotto.
- `dispensa-pagina-prodotto.spec.ts` (14): stessa cosa. Il ritorno da una marca deve trovarla
  aperta, col fuoco sul suo link.
- `dispensa-prodotti.spec.ts` (8): la tabella e «sul telefono le righe compatte» vanno
  riscritte sulla riga del prodotto più le marche aperte. Controllare anche l'ordine, i prezzi
  e «più conveniente».
- `dispensa-scorte.spec.ts` (almeno 2): con una marca sola −1/+1 sono nel `group-row`.
- `dispensa-voci.spec.ts`: da lanciare. Il totale non è più «5 pezzi · 4,5 litri · medio» in
  una stringa sola, ma «Medio» più «5 pezzi · 4,5 litri». «Nessuna marca» sta sotto il nome.
  Il link «Aggiungi una marca a X» c'è solo a marche aperte.
- `volantini.spec.ts`: da lanciare, non dovrebbe cambiare nulla.

Già a posto: `e2e/dispensa-pagina.spec.ts` (nuovo, 6/6) e `lib/stock.test.ts` (`matchesSearch`,
`marcheText`, `groupSummary.total`).

Ritocchi dopo (2026-12-29): la colonna non ha più un limite di larghezza (via `max-w-3xl`);
nelle marche aperte, dopo il ⋯, uno spazio grande come la freccia del prodotto, così i ⋯ e
−1/+1 delle marche stanno in colonna con quelli del prodotto; una marca senza −1/+1 non ha la colonna vuota della scorta (spostava il ⋯ di 12 px).

## Dispensa: il nome della marca (2026-12-29)

Cosa è cambiato: la marca ha un campo «Nome» facoltativo (`variantName`, colonna
`variant_name`, migrazione 0022, già applicata al DB vero e a quello dei test). Si scrive
dopo la marca: «Svelto Maxipacco» nella riga, «2 marche: Svelto, Svelto Maxipacco» sotto il
prodotto, «Svelto Maxipacco Detergente piatti · 3 Litro» nei menu e in «Metti in dispensa».

Test da scrivere:

- unitari (`lib/stock.test.ts`): `brandText`, `productTitle` e `productLabel` col nome;
  `marcheText` con lo stesso marchio e nomi diversi («2 marche: Svelto, Svelto Maxipacco»),
  e lo stesso marchio e nome due volte (allora con la confezione); l'ordine delle marche
  (`variantsOf`: marca, poi nome, poi quantità); `matchesSearch` trova «maxipacco».
- API (`router.test.ts`): `POST` e `PATCH /products` col nome; `null` lo svuota, omesso resta;
  più di 80 caratteri: 400.
- e2e (`dispensa-pagina-prodotto.spec.ts`): scrivere «Maxipacco» e salvare manda
  `variantName`, l'avviso dice «Salvata «Svelto Maxipacco Detergente piatti · …»», la riga
  mostra «Svelto Maxipacco»; una marca nuova senza nome non lo manda.

## Dispensa: le confezioni della marca (2026-12-29)

Cosa è cambiato (sostituisce «pezzi per confezione», di poco prima): la marca è un pezzo
(quantità + unità di una bottiglia) e ha le sue confezioni (`dispensa_packs`, migrazione 0024
già applicata al DB vero e a quello dei test: ogni marca ha ricevuto una confezione col prezzo,
il negozio e i pezzi che aveva; `pieces_per_pack`, `package_price` e `store_id` sono usciti da
`dispensa_products`). Ogni confezione: pezzi 1–999, prezzo, negozio. `dispensa_links.pack_id`
ricorda la confezione scelta in «Metti in dispensa».

Test già adattati solo perché compilino (non lanciati): `stock.test.ts` (il prodotto finto ha
una confezione con lo stesso id, `unitPrice`/`unitPriceText` col secondo argomento,
`cheapestPackIds`), `stockIn.test.ts` e `pantry.test.ts` (`packId: null`). Da lanciare e
correggere se serve.
`services/api/.../router.test.ts` manda ancora `packagePrice`/`storeId` alla marca (17 righe):
ora l'API li ignora e quei casi falliranno; vanno riscritti con `packs`.

Test da scrivere:

- unitari (`lib/stock.test.ts`): `packName` («Singola», «Pacco da 6»); `unitPrice` con un pacco
  (2,10 € per 6 × 1 l = 0,35); `piecePriceText` (null con 1 pezzo, senza prezzo o con
  quantità 1); `packDetails`, `packLabel`; `cheapestPackIds` tra le confezioni di due marche
  (il pacco della marca cara può essere il più conveniente); `sizeText` senza più «pacco da».
- unitari (`lib/stockIn.test.ts`): `initialChoice` con `link.packId` (c'è: quella; sparita: la
  prima; a occhio: null); `dropGone` con una confezione tolta (torna alla prima, non conta come
  sparita); `effectText` 2 × pacco da 6 → «+12 pezzi»; `stockInItems` manda `packId`;
  `stockInOptions` (una voce per confezione, la sola singola senza nome, a occhio una per
  marca, in ordine); `choiceValue`/`choiceOf` andata e ritorno.
- API (`router.test.ts`): `POST /products` senza `packs` → una singola senza prezzo; con
  `packs`; `PATCH` con `packs` (quella con l'id resta e cambia, una nuova si crea, una che manca
  sparisce e il collegamento che la ricordava torna a null); `packs: []` 400; pezzi 0, 1000,
  2,5: 400; ordine (pezzi, poi prezzo).
- API (`router.stockin.test.ts`): 2 acquisti con un pacco da 6 → movimento di 12; senza
  `packId` → 2; un `packId` di un'altra marca → 404 e niente carico; il collegamento salva il
  `packId`; un prodotto nuovo crea marca e singola; `GET /links` dà `packId`.
- e2e (il mock dà già `packs`, e accetta ancora `packagePrice` di comodo):
  `dispensa-pagina.spec.ts`/`dispensa-prodotti.spec.ts` le righe «Singola 2,97 € · …» e «più
  conveniente» sulla confezione; `dispensa-pagina-prodotto.spec.ts` i riquadri «Un pezzo» e
  «Confezioni» (aggiungi: fuoco sui pezzi, nome che diventa «Pacco da 6»; togli: fuoco su
  «Aggiungi»; l'ultima non si toglie; il `PATCH` manda `packs` con gli id); `dispensa-scorte`
  «Carico…» con la confezione (pacco da 6 × 2 → `quantity: 12`, «= 12 pezzi»); `volantini.spec.ts` «Metti in dispensa» con le voci
  per confezione e «+12 pezzi».

Dati veri da sistemare a mano: Svelto ora ha «Singola» a 1,00 € e «Pacco da 3» a 2,97 € (l'ha
sistemato il proprietario; il Nome «Pacco da 3» forse va tolto); Felce Azzurra («conf da 2» in
Extra) va riscritta con la confezione «Pacco da 2». La scorta già scritta resta com'è.

## Dispensa: il negozio nel carico (2026-12-29)

Cosa è cambiato: le confezioni non hanno più il negozio e la Dispensa non ha più la sua lista
di negozi (migrazione 0025: tolti `dispensa_stores`, `dispensa_packs.store_id`,
`dispensa_stock_movements.store_id`; 0026: `retailer_slug` e `store_name` sul carico; tutte e
due già applicate al DB vero e a quello dei test, backup `risparmiocasa-20261229-015826.dump`).
Tolti la finestra «Negozi», il suo pulsante e le route `/api/dispensa/stores`. Il negozio si
sceglie in «Carico…» con `StorePicker` (Combobox di shadcn aggiunta a `@rc/ui`, col wrapper) tra
le insegne dei Volantini o scritto a mano; «Metti in dispensa» manda l'insegna dello scontrino.
Il mock degli e2e non ha più `stores`/`storeId` e serve `/api/volantini/retailers` solo con
`opts.retailers`.

Test già adattati solo perché compilino (non lanciati): `stock.test.ts` (niente `storeId` nel
prodotto finto, il movimento ha `store: null`).
Da adattare: `dispensa-pagina.spec.ts` e `dispensa-prodotti.spec.ts` usano ancora `stores:` e
`storeId` (righe 35/51, 33/43/51/221/258/302): togliere i negozi; la riga 302 controllava
`storeId: EUROSPIN` nel carico, ora va su `store: { name, retailerSlug }` scelto dalla casella.
`router.test.ts` (API) crea negozi con `POST /stores` (righe 67/69, nel `beforeAll`: fallisce
tutto il file) e li usa in marche e movimenti (`storeId`, righe 87–279): togliere i negozi, i
casi «negozio di un altro utente: 404» non hanno più senso.

Test da scrivere:

- unitari (nuovo `lib/stores.test.ts`): `storeKey`/`sameStore` (stessa insegna; senza insegna
  stesso nome senza maiuscole né accenti); `storeOptions` senza ricerca (prima gli ultimi usati
  col logo dell'insegna, poi le catene diffuse senza doppioni), con «conad» (Conad prima di Pet
  Store Conad, al più 50), con «Amazon» (in fondo «Usa «Amazon»»; non c'è se un'insegna si
  chiama proprio così; un negozio scritto a mano già usato si trova); `readRecentStores` con un
  valore rovinato → `[]`; `rememberStore` mette in cima, toglie il doppione, al più 5.
- API (`router.test.ts`): un carico con `store: { name: 'Conad', retailerSlug: 'conad' }` lo
  salva e `GET` dei movimenti lo dà; con solo il nome → `retailerSlug: null`; uno scarico con
  `store` non lo salva; `/stores` 404.
- API (`router.stockin.test.ts`): `store` nel corpo → su ogni movimento del carico; senza →
  `store: null`; un carico ripetuto non lo cambia.
- e2e (`dispensa-scorte.spec.ts`, con `opts.retailers`): «Carico…» → Negozio, «con» → Conad
  in cima, Invio → il `POST` manda `store: { name: 'Conad', retailerSlug: 'conad' }`; «Amazon»
  → «Usa «Amazon»» → `store: { name: 'Amazon' }`; svuotato il campo → niente `store`; il
  negozio usato è quello di partenza del carico dopo (localStorage `rc:dispensa:negozi`);
  `dispensa-pagina-prodotto.spec.ts`: la confezione ha solo Pezzi, Prezzo e «Togli»;
  `volantini.spec.ts`: «Metti in dispensa» manda `store` con l'insegna dello scontrino.

Provato a mano sul DB vero, senza salvare: la riga della marca senza negozio, la confezione
nella pagina della marca, «Carico…» con la casella (catene diffuse, «conad», «Usa «Amazon»»,
Invio), nessun errore in console. Non provato: un carico salvato con il negozio, «Metti in
dispensa» con l'insegna (serve chiudere una spesa vera).

## Dispensa: −1/+1 sempre sulle marche (2026-12-29)

Cosa è cambiato: anche un prodotto con una marca sola ha −1/+1 sulla riga della marca, non più
su quella del prodotto (che mostra solo livello e totale). Per contare bisogna aprire il
prodotto.

Da adattare: gli e2e che premono «Togli un pezzo di X» / «Aggiungi un pezzo di X» su un
prodotto con una marca sola senza aprirlo (`dispensa-scorte`, `dispensa-voci`,
`dispensa-pagina`, `dispensa-prodotti`, lo smoke `dispensa.spec.ts`): prima la freccia «Mostra
marche e prezzi di X». Da scrivere (`dispensa-pagina.spec.ts`): la riga del prodotto con una
marca sola non ha −1/+1, quella della marca sì; a occhio nessuna delle due.

Provato a mano (computer e 390 px): Asciugatutto (una marca) e Detergente piatti (due) hanno
−1/+1 sulle marche, allineati coi ⋯.

## Dispensa e Offerte: via «ti serve!», «Finito» → «Terminato» (2026-12-29)

Cosa è cambiato: il livello 0 si chiama «Terminato» (`LEVELS`: pillola, menu, pulsanti di «Da
controllare», testi «0 pezzi · terminato», «In dispensa: terminato»). «ti serve!» (`TiServe`,
tolto) non c'è più: nella riga del prodotto resta la pillola del livello; nelle Offerte il testo
della dispensa dice già il livello e nell'elenco a sinistra c'è la pillola (`neededLevel` in
`lib/pantry.ts`). Poi anche il filtro «Ti servono N» è diventato «Da comprare N», i conteggi
«N da comprare» (anche con 1) e «Niente che ti serve qui.» «Niente da comprare qui.»: da
adattare `dispensa-pagina.spec.ts` 75/138/139 e i test che premono «Ti servono».

Da adattare (non lanciati): `stock.test.ts` righe 303/313 («finito» → «terminato»);
e2e che cercano «ti serve!» (`dispensa-voci` 39/53, `dispensa-prodotti` 122–186,
`dispensa-scorte` 28–45) → la pillola «Terminato»/«Poco»; `dispensa-voci` 101 («· finito»);
`dispensa-scorte` 120 (pulsante «Finito» → «Terminato»), 204 («se è finito» → «terminato»);
`volantini.spec.ts` 686–702 («ti serve» nel gruppo e nell'elenco → la pillola «Poco»). Da scrivere: `neededLevel`
(terminato → 0, poco → 1, medio/tanto → null) in `pantry.test.ts`; e2e Offerte: la pillola
accanto al prodotto collegato e terminato nell'elenco.

Provato a mano: la scheda Cucina con «Terminato» e senza «ti serve!»; nelle Offerte dei dati
veri nessun prodotto è collegato alla dispensa, quindi la pillola dell'elenco non si è vista.

## Breadcrumb di shadcn nelle pagine dentro un'app (2026-12-29)

Cosa è cambiato: aggiunta la Breadcrumb di shadcn a `@rc/ui` (col wrapper). `AppCrumbs` (nuovo,
`components/AppCrumbs.tsx`, `nav` «Sei qui»): la prima voce è l'app col cerchietto colorato. Nelle
pagine del prodotto e della marca della Dispensa sostituisce «Torna alla Dispensa» (Dispensa ›
Nuovo prodotto; Dispensa › Detergente piatti › Svelto, col prodotto che porta alla sua pagina);
nella pagina di un'utilità sostituisce le breadcrumb fatte a mano (Utilità › Calcolatrice, senza
più «Home»). Niente fascia colorata in cima (provata e tolta).

Da adattare: e2e che premono «Torna alla Dispensa» nelle pagine del prodotto o della marca
(ora è il link «Dispensa» nelle breadcrumb: `dispensa-pagina-prodotto.spec.ts` righe 41, 88,
201–266) o che cercano le breadcrumb di un'utilità con «Home»
(`utilita.spec.ts`, se lo fa). Da scrivere (`dispensa-pagina-prodotto.spec.ts`): le breadcrumb
della marca hanno il prodotto, che apre la sua pagina; con modifiche non salvate «Dispensa»
chiede «Uscire senza salvare?».

Provato a mano: marca (chiaro e scuro), nuovo prodotto a 390 px, Calcolatrice; nessun errore.

## Pulsanti del colore dell'app (2026-12-29)

Cosa è cambiato: il pulsante pieno (variante `default` del primitivo `button`, e `buttonVariants()`
sui link) è `bg-app text-app-foreground hover:bg-app/80`: giallo in Dispensa, viola in Utilità,
corallo in Volantini, azzurro in Depuratore, lilla sul sito; nelle finestre anche (il tema sta
pure sul `body`). `primary` resta blu notte per link, spunte, interruttori e schede attive.

Da scrivere (`theme-contrast.test.ts`): per ogni app `--app-foreground` su `--app` ≥ 4,5:1, in
chiaro e in scuro, e anche sull'80% di `--app` sopra lo sfondo (il passaggio del mouse; in scuro
oggi 4,68 per Volantini e 4,69 per Utilità, appena sopra). Gli e2e non dipendono dal colore.

Provato a mano: Dispensa (chiaro e scuro), Utilità, Preset dei Volantini, home (le schede delle
app con «Apri» del loro colore), la finestra Categorie, «Salva» spento.

Da guardare a mano, una volta, sul DB vero (dopo la migrazione 0021):

- le 8 categorie con le loro icone e i loro colori, in chiaro e in scuro;
- un prodotto con 3 marche (WC Disincrostante): si apre, mostra i prezzi, «più conveniente»;
- il telefono (390 px): livello e scorta vanno sotto il nome, niente esce dalla scheda;
- i ⋯ di prodotti e marche in colonna, sul computer e sul telefono.
