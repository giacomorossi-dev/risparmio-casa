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
  2,5: 400; il negozio di una confezione di un altro utente: 404; ordine (pezzi, poi prezzo).
- API (`router.stockin.test.ts`): 2 acquisti con un pacco da 6 → movimento di 12; senza
  `packId` → 2; un `packId` di un'altra marca → 404 e niente carico; il collegamento salva il
  `packId`; un prodotto nuovo crea marca e singola; `GET /links` dà `packId`.
- e2e (il mock dà già `packs`, e accetta ancora `packagePrice`/`storeId` di comodo):
  `dispensa-pagina.spec.ts`/`dispensa-prodotti.spec.ts` le righe «Singola 2,97 € · …» e «più
  conveniente» sulla confezione; `dispensa-pagina-prodotto.spec.ts` i riquadri «Un pezzo» e
  «Confezioni» (aggiungi: fuoco sui pezzi, nome che diventa «Pacco da 6»; togli: fuoco su
  «Aggiungi»; l'ultima non si toglie; il `PATCH` manda `packs` con gli id); `dispensa-scorte`
  «Carico…» con la confezione (pacco da 6 × 2 → `quantity: 12`, «= 12 pezzi», il negozio segue
  la confezione finché non lo si sceglie); `volantini.spec.ts` «Metti in dispensa» con le voci
  per confezione e «+12 pezzi».

Dati veri da sistemare a mano: Svelto (Nome «Pacco da 3», 3 Pezzo, una «Singola» a 2,97 €) va
riscritto come una bottiglia con la confezione «Pacco da 3» a 2,97 €; Felce Azzurra («conf da 2»
in Extra) idem. La scorta già scritta resta com'è.

Da guardare a mano, una volta, sul DB vero (dopo la migrazione 0021):

- le 8 categorie con le loro icone e i loro colori, in chiaro e in scuro;
- un prodotto con 3 marche (WC Disincrostante): si apre, mostra i prezzi, «più conveniente»;
- il telefono (390 px): livello e scorta vanno sotto il nome, niente esce dalla scheda;
- i ⋯ di prodotti e marche in colonna, sul computer e sul telefono.
