# Utilità ovunque: pannello, ritocchi e utilità nuove

Data: 2026-12-27. Richiesta del proprietario: «migliorare e aggiungere utility … sia a livello di navigazione con pagine ma anche a livello di toolbar, es widget, per usarle ovunque nell'app al bisogno senza fare avanti e indietro». Poi: «parti tu con una proposta, poi aggiustiamo». Le scelte qui sotto sono quindi mie, da aggiustare insieme.

## Perché

Mentre si guardano le offerte, la lista o la dispensa, servono conti al volo: quanto costa al litro, che sconto è, quanto manca al buono. Oggi bisogna lasciare la pagina, aprire Utilità, fare il conto e tornare indietro.

## Obiettivi

- Le utilità si aprono da un pulsante nell'intestazione, in una finestra galleggiante sopra la pagina in cui si è, che si sposta dove non dà fastidio, senza cambiare pagina.
- Le pagine `/utilita` e `/utilita/<nome>` restano com'erano.
- I numeri scritti restano chiudendo il pannello e cambiando pagina; si cancellano con «Ricomincia».
- Ritocchi alle utilità esistenti e 4 utilità nuove legate alla spesa.

Fuori da questo giro: compilare le utilità con i dati della pagina (per esempio il prezzo di un'offerta), salvare i numeri nel database o tra un riavvio e l'altro, scorciatoie da tastiera.

Da evitare: un pannello che blocca la pagina (come una finestra modale) o che copre sempre lo stesso punto toglierebbe proprio la possibilità di leggere i prezzi mentre si fa il conto.

## Approcci considerati

1. **Finestra galleggiante e trascinabile** (scelta, su richiesta del proprietario: «il pannello widget deve essere floattante e draggabile in giro per la pagina, per non coprire magari cosa si sta guardando»): non modale, la pagina sotto resta usabile; si sposta dove non copre quello che si guarda.
2. Pannello laterale fisso a destra (la mia prima proposta): copre sempre lo stesso pezzo di pagina, che può essere proprio quello che serve.
3. Finestra modale (Dialog/Drawer di shadcn): copre la pagina e la blocca, il contrario di quello che serve.

## Pannello

- Pulsante «Utilità» (icona calcolatrice, testo da `sm`) nell'intestazione, prima dell'ingranaggio. `aria-expanded`, `aria-controls`.
- Finestra `<section aria-label="Utilità">` col tema `theme-utilita`, non modale, fissa sullo schermo (resta lì scorrendo la pagina), larga 22 rem (sul telefono la larghezza dello schermo meno 16 px), alta al più il 70% dello schermo, il contenuto scorre dentro.
- Si sposta trascinando la barra del titolo, col mouse o col dito (pointer events, niente librerie); resta sempre dentro lo schermo, anche quando la finestra del browser cambia misura. Da tastiera: sulla maniglia «Sposta» le frecce la spostano di 16 px (con Maiusc 64 px). La posizione si ricorda nel browser (localStorage `utilita:panel`); la prima volta sta in alto a destra, sotto l'intestazione.
- «Riduci» la chiude alla sola barra del titolo (resta dov'è, i numeri restano), «Espandi» la riapre.
- Aprendola il fuoco va nella finestra (la ricerca, o l'utilità aperta); Esc o ✕ la chiudono e il fuoco torna sul pulsante.
- Elenco: ricerca (la stessa di `/utilita`), le fissate, poi le sezioni; ogni voce apre l'utilità nella finestra.
- Utilità aperta: «← Tutte le utilità», nome, descrizione, «Fissa», «Ricomincia», «Apri come pagina» (va alla pagina e chiude la finestra), l'avviso «risultato indicativo» se serve, il corpo dell'utilità.
- Le ultime 6 utilità aperte restano montate (nascoste), così i loro numeri restano; la finestra resta montata dopo la prima apertura, anche cambiando pagina. Il suo codice si carica alla prima apertura.
- Le fissate valgono ovunque: pagina e finestra leggono lo stesso stato (localStorage `utilita:pinned`, aggiornato in tutte le parti della pagina e nelle altre schede).

## Ritocchi alle utilità esistenti

- I campi numerici accettano «1,29 €», «20%», «1.234,56» e spazi (`parseNumber` in `lib/calc/parse.ts`).
- I risultati ci sono sempre, con «—» finché mancano i dati (niente righe che compaiono: Sconto, Gas, Piastrelle, Riscala ricetta, Adatta lo stampo).
- Valori di partenza con la virgola («0,25», non «0.25»); etichetta sopra il campo a `gap-2`.
- «Ricomincia» anche nella pagina dell'utilità.

## Utilità nuove

- **Confronta prezzi** (Risparmio): da 2 a 6 prodotti con prezzo, quantità (anche «4x125») e unità (g, kg, ml, cl, l, pezzi); per ognuno il prezzo al kg, al litro o al pezzo, il più conveniente segnato e gli altri con quanto costano di più in percentuale. Unità di tipo diverso (kg con litri) non si confrontano, e lo dice.
- **Calcolatrice** (Conversioni e calcoli): un campo per il conto, con la virgola, + − × ÷ (anche x, *, /, :), parentesi e percentuali da cassa («50 - 20%» = 40, «50 × 20%» = 10). Risultato mentre si scrive; Invio mette il conto nei «Conti fatti» (gli ultimi 10, solo finché la pagina è aperta), e toccarne uno rimette il risultato nel campo.
- **Che sconto è?** (Risparmio): prezzo prima e prezzo ora → sconto in percentuale e risparmio; se ora costa di più, lo dice.
- **Buono spesa** (Risparmio): soglia, buono, la tua spesa → quanto manca per il buono e lo sconto reale (buono diviso la spesa, almeno la soglia).

La logica sta in funzioni pure con test (`lib/calc`), come le altre utilità.

## Lasciato a chi costruisce

Icone, testi di dettaglio, disposizione dei campi nelle utilità nuove, nel rispetto delle regole di progetto (spaziature a multipli di 4, niente parti che compaiono secondo i dati, wrapper di `@rc/ui`).
