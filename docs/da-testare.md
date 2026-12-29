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

## Dispensa: pezzi per confezione (2026-12-29)

Cosa è cambiato: la marca ha «Pezzi per confezione» (`piecesPerPack`, colonna
`pieces_per_pack` 1–999 con CHECK, di partenza 1, migrazione 0023 già applicata al DB vero e
a quello dei test). La scorta conta i pezzi: −1/+1 ne spostano uno; «Carico…» chiede le
confezioni (etichetta «Confezioni», «= 6 pezzi» annunciato) e registra confezioni × pezzi;
`POST /stock-in` moltiplica ogni acquisto per i pezzi della marca scelta (anche quella di un
prodotto con lo stesso nome; un prodotto nuovo vale 1). La somma nell'unità del prodotto conta
un pezzo come quantità ÷ pezzi (pacco 3 × 1 l: 2 pezzi = 2 litri). Nella riga «pacco da 3» e
«0,99 € al pezzo» (non se la quantità è proprio il numero dei pezzi).

Test da scrivere:

- unitari (`lib/stock.test.ts`): `sizeText` con «pacco da 3»; `piecePriceText` (null con 1
  pezzo, senza prezzo, o con quantità = pezzi); `groupSummary` con una marca da 3 Litro in
  pacco da 3 e 2 pezzi → «2 pezzi · 2 litri»; (`lib/stockIn.test.ts`) `effectText` con 2
  acquisti di una marca da 3 → «+6 pezzi».
- API (`router.test.ts`, `router.stockin.test.ts`): `POST`/`PATCH /products` con
  `piecesPerPack` (0, 1000 e 2,5: 400); stock-in di 2 su una marca da 3 → movimento di 6; su un
  prodotto nuovo → 2; su un omonimo la cui prima marca è da 3 → 6.
- e2e: `dispensa-scorte.spec.ts` «Carico…» di una marca da 3 con 2 confezioni manda
  `quantity: 6` e dice «= 6 pezzi»; `dispensa-pagina-prodotto.spec.ts` il campo (vuoto = 1,
  «2,5» dice l'errore e Salva resta spento); `volantini.spec.ts` «Metti in dispensa» con una
  marca da 3 dice «+6 pezzi».
- Dati veri: Svelto («Pacco da 3» in Extra) e Felce Azzurra («conf da 2») hanno ancora 1:
  li imposta il proprietario, e la scorta già scritta resta com'è.

Da guardare a mano, una volta, sul DB vero (dopo la migrazione 0021):

- le 8 categorie con le loro icone e i loro colori, in chiaro e in scuro;
- un prodotto con 3 marche (WC Disincrostante): si apre, mostra i prezzi, «più conveniente»;
- il telefono (390 px): livello e scorta vanno sotto il nome, niente esce dalla scheda;
- i ⋯ di prodotti e marche in colonna, sul computer e sul telefono.
