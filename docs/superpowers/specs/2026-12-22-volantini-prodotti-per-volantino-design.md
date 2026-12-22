# Volantini: quanti prodotti per volantino, niente "Letto", conti chiari

Richiesta del 2026-12-22 ("falli tutti poi vediamo"), dopo le proposte sulla scheda Volantini.

## Cosa

1. **Niente "Letto".** Lo stato si vede solo quando dice qualcosa: in lettura, in coda, saltato,
   errore, da leggere, annullato, scaduto. Un volantino letto da cui non è uscito nessun prodotto
   dice "Nessun prodotto".
2. **Prodotti trovati per volantino.** L'API manda `productCount` per ogni volantino (i prodotti
   salvati finora: cresce durante la lettura). Sul computer una colonna "Prodotti" (numero; "—" per
   chi non ha ancora letto nessuna pagina). Sul telefono nella riga del negozio: "Conad · fino al
   24/12 · 292 prodotti".
3. **Unire i volantini con lo stesso titolo: no.** Nei dati veri "Buone Feste" di Conad, Conad City
   e Conad Superstore ha 25, 21 e 29 pagine e 292, 187 e 361 prodotti: stesso titolo, volantini
   diversi. Il conto dei prodotti rende visibile la differenza.
4. **Conti.** Il numero sulla linguetta Volantini (i letti, 27) contro "32 volantini attivi"
   dell'intestazione confonde: la linguetta non ha più numero.

## Telefono

Riga: titolo con "Apri" a destra; sotto negozio · scadenza · prodotti; la terza riga (stato a
sinistra, azione a destra) solo se c'è uno stato o un'azione. Un volantino letto sta in due righe.

## Scelte mie

Niente ordinamento per prodotti; "Prodotti" mostra il numero da quando è stata letta almeno una
pagina (o il volantino è letto), altrimenti "—".
