# «Quale conviene?» in Utilità e storico delle utilità

Data: 2026-12-28. Richiesta del proprietario, dopo la mia proposta di far confluire Quale conviene in Utilità: «si, vai così. quale conviene deve essere qualcosa di più immediato per capire cosa conviene. sia per questo sia per le utils manteniamo uno storico come la calcolatrice, per vedere i confronti precedenti». Le scelte segnate «mia» sono da aggiustare insieme.

## Perché

Quale conviene è nata come sito pubblico: 25 pagine di categoria con guide e domande frequenti per farsi trovare su Google, un'introduzione, link da condividere, categorie personalizzate. Qui l'app è solo in locale e la usa il proprietario: serve una cosa da aprire al volo, scrivere due o tre prezzi e vedere quale conviene. Il cuore c'è già nell'utilità «Confronta prezzi», che si apre anche dalla finestra Utilità su ogni pagina.

Lo storico serve a ritrovare i confronti e i conti fatti prima (il prezzo al litro del detersivo visto ieri, lo sconto calcolato in negozio), come oggi «Conti fatti» della calcolatrice, che però si perdono ricaricando la pagina.

## Obiettivi

- L'utilità «Confronta prezzi» diventa «Quale conviene?», più immediata, e confronta anche per uso (al lavaggio, alla capsula, al rotolo, allo strappo).
- L'app Quale conviene sparisce: il vecchio indirizzo porta all'utilità.
- Ogni utilità ha il suo storico, sotto l'utilità, nella pagina e nella finestra; resta ricaricando la pagina.

Fuori da questo giro: storico nel database o condiviso tra PC diversi, uno storico unico di tutte le utilità, nomi dei prodotti nel confronto, le guide delle categorie, l'uso dal telefono fuori casa (l'app resta solo in locale).

Da evitare: uno storico che si riempie di conti a metà (una voce per ogni cifra scritta), o che costringe a premere un pulsante per tenere un conto: tutti e due tolgono l'immediatezza che il proprietario chiede.

## Approcci considerati

1. **Far confluire Quale conviene nell'utilità esistente** (scelto dal proprietario): un solo strumento per la stessa cosa, già nella finestra galleggiante; si perdono le guide, le categorie e i link da condividere, che servivano al sito pubblico.
2. Tenerla come app a sé, rifatta in stile Morbido: tanto lavoro per due strumenti che fanno la stessa cosa.
3. Tenerla com'è: resta l'unico pezzo con lo stile vecchio e un codice portato da un altro progetto.

Per lo storico:

1. **Voci scritte da sole** (mia): appena c'è un risultato e i numeri sono fermi da un secondo; finché si continua a cambiare lo stesso conto, la voce si aggiorna invece di moltiplicarsi. Nessun gesto in più.
2. Un pulsante «Tieni» (o Invio) in ogni utilità, come la calcolatrice: più controllo, ma ci si dimentica di premerlo e serve un gesto in più.
3. Una voce ogni volta che i numeri si fermano, senza aggiornare: si riempie di conti a metà.

## «Quale conviene?»

- L'utilità si chiama «Quale conviene?» (slug `confronta-prezzi` invariato, così le preferite già fissate restano; mia), ed è la prima delle utilità del Risparmio (mia: la scheda in home non c'è più). Descrizione e parole di ricerca la dicono anche «al lavaggio, alla capsula, al rotolo».
- Unità: g, kg, ml, cl, l, pezzi, lavaggi, capsule, rotoli, strappi (elenco fisso, mia: più immediato di un nome da scrivere). Ogni uso è un tipo suo: lavaggi con lavaggi, rotoli con rotoli; mescolati, «Non si confrontano …» come oggi tra chili e litri. I lavaggi valgono per tutti i detersivi, anche in capsule o pastiglie (30 capsule da lavatrice = 30 lavaggi), così liquido e capsule si confrontano; «capsule» è per il caffè (mia). Il risultato dice «al lavaggio», «alla capsula», «al rotolo», «allo strappo», «al pezzo».
- Prezzi piccoli leggibili: sotto 0,10 € tre decimali, sotto 0,01 € quattro (0,0045 € allo strappo, non 0,00 €).
- L'unità segue: un prodotto la cui unità non è stata scelta a mano prende quella del primo prodotto, anche quelli aggiunti dopo. Scegli «l» sul primo e il secondo è già in litri.
- La quantità capisce anche l'unità scritta: «500 ml», «1,5l», «4x125 g», «30 lavaggi» mettono l'unità nel menu (conta come scelta a mano). Il menu resta, per chi preferisce.
- Più compatta (mia, pensando anche alla finestra larga 22 rem): il verdetto sta in cima, sopra i prodotti; ogni prodotto è una riga leggera (numero, prezzo, quantità, unità, ×) con sotto, piccolo, il suo prezzo per unità e quanto costa in più, senza un riquadro per prodotto.
- Il verdetto più chiaro: «Conviene il 2°: 1,29 € al litro» e, con due prodotti, «Il 1° costa il 16% in più». A pari prezzo più conveniente: «Convengono il 1° e il 3°: …» con il segno su tutti e due; tutti uguali: «Costano uguale: 1,29 € al litro» (come in Dispensa, dove a pari prezzo vale per tutti e tutti uguali non segna nessuno).
- Un prodotto solo ha già il suo prezzo per unità (il verdetto aspetta il secondo).
- In «Come funziona», presi dalle guide di Quale conviene: i detersivi si confrontano al lavaggio, anche quelli in capsule, e il caffè in capsule alla capsula, non al litro o al chilo (un concentrato da 750 ml per 44 lavaggi batte spesso un 1,5 l per 24); la carta igienica allo strappo, rotoli per strappi a rotolo (12 rotoli possono essere 1.800 o 3.000 strappi); il formato grande conviene quasi sempre, ma non sempre: si guarda il prezzo per unità. La spiegazione tiene il suo «Esempio».

## Via l'app Quale conviene

- Tolti: `features/quale-conviene/`, `routes/quale-conviene/`, `e2e/quale-conviene.spec.ts`, la voce in `APPS`, il tema `.theme-quale-conviene` (e in `THEMES` del test dei contrasti), le chiavi `subapps.quale-conviene.*`, l'eccezione in `biome.json`, la sezione in CLAUDE.md. Restano quattro app: in home e nel logo tre cerchi o pallini per riga e il quarto centrato sotto, come già previsto.
- `/quale-conviene` e ogni indirizzo sotto portano a `/utilita/confronta-prezzi` (rimando, non pagina).
- I test e2e che usavano `/quale-conviene` (home, finestra Utilità, l'attesa del server in `playwright.config.ts`) passano ad altre pagine.
- I dati vecchi nel browser (`qc:*`, confronti recenti) restano dove sono, inutilizzati (mia: nessun danno, non vale il codice per cancellarli).

## Storico

- Sotto ogni utilità, nella pagina e nella finestra, la sezione «Calcoli fatti» («Confronti fatti» in «Quale conviene?», «Conti fatti» nella calcolatrice), sempre presente: vuota dice «Ancora nessuno: i calcoli che fai restano qui.».
- Quando si scrive una voce: appena l'utilità ha un risultato e i numeri sono diversi da quelli di partenza, dopo 1 secondo senza modifiche. Continuando a cambiare lo stesso conto, la voce si aggiorna e resta in cima. Una voce resta ferma quando i suoi numeri non cambiano da 10 secondi: la modifica dopo comincia una voce nuova (mia: finito lo sconto del prodotto A, scrivere sopra quello del prodotto B non cancella A; correggere un errore dopo 10 secondi lascia anche la voce sbagliata, che si toglie con la ×). Una voce nuova comincia anche dopo «Ricomincia», dopo aver riaperto una voce vecchia, dopo aver svuotato i campi (tornati come all'inizio) e ricaricando la pagina.
- Un risultato è un risultato mostrato, non «—» (mia): in «Quale conviene?» basta un prodotto col suo prezzo per unità («1 l a 1,29 € · 1,29 € al litro»), «Non si confrontano …» non conta; nelle utilità con un campo facoltativo (Buono spesa) conta quello che l'utilità già mostra. La calcolatrice resta com'è: ogni Invio è una voce.
- Ogni voce: in grassetto i risultati, sotto, piccoli, i numeri scritti (con il nome del campo: «Prezzo prima 2,49 · Prezzo ora 1,79»), e quando («oggi 15:42», «ieri 9:10», «3 dic»). «Quale conviene?» la scrive a modo suo: «1 l a 1,29 € · 500 ml a 0,75 €» e «Conviene il 1°: 1,29 € al litro». Le voci a metà (senza risultato) non si scrivono; se si esce a metà, la voce resta com'era all'ultimo risultato.
- Toccare una voce rimette quei numeri nell'utilità (nella calcolatrice il risultato nel campo, come oggi); il fuoco resta sulla voce. Cambiandoli parte una voce nuova, quella vecchia resta. La × toglie la voce (il fuoco va sulla voce dopo, se no su quella prima, se no sul titolo della sezione).
- Si vedono le ultime 5, le altre con «Mostra tutti gli N» (come negozi e prodotti dei preset); al più 20 per utilità, le più vecchie escono.
- Sta nel browser (localStorage `utilita:storico`), come le preferite: pagina, finestra e altre schede vedono lo stesso storico, e c'è un punto solo da spostare sul database più avanti. La stessa utilità aperta nella pagina e nella finestra scrive due voci diverse.

## Lasciato a chi costruisce

- Come le utilità espongono numeri e risultati allo storico (l'idea: uno stato per campo con un nome stabile al posto di `useState`, che sa ripartire dai numeri di una voce; i campi e i risultati del kit danno etichetta e testo per la voce).
- Dove sta il codice dello storico e la sua forma nel browser, purché un valore rovinato o di una versione vecchia non rompa l'utilità (si riparte dai numeri di partenza).
- I test: la logica pura (unità scritte nella quantità, verdetto, prezzi piccoli, regola delle voci) con Vitest; e2e per «Quale conviene?», lo storico nella pagina e nella finestra, il rimando da `/quale-conviene`.
