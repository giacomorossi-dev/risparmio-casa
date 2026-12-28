# Dispensa: la pagina del prodotto — design

Data: 2026-12-28. Approvato nella conversazione: approccio A (pagina con «Salva», anche per il prodotto nuovo).

## Perché

La finestra «Nuovo prodotto» / «Modifica prodotto» ha 10 campi: troppi per una finestra. Il prodotto avrà una pagina sua, che più avanti ospiterà anche le statistiche (date degli acquisti, utilizzo…). Per ora la pagina ha **solo i dati da modificare**.

## Obiettivi

- `/dispensa/prodotto/$id` modifica un prodotto, `/dispensa/nuovo` ne crea uno: stessi campi, stessa pagina.
- Gli stessi campi e le stesse regole di oggi (controlli dei numeri, foto con `react-dropzone`, salvataggio di prodotto e foto con una rilettura), divisi in riquadri.
- Si arriva alla pagina da «Modifica» nel menu ⋯, dal nome del prodotto nella riga, da «Nuovo prodotto».

## Fuori (per ora)

- Statistiche, storico dei prezzi, storico dei livelli: dopo, come altre sezioni della pagina.
- «Carico…» ed «Elimina» restano nel menu ⋯ della riga, non vanno nella pagina.
- Niente salvataggio campo per campo.

## Approcci considerati

- **A. Pagina con «Salva»** (scelto): la logica della finestra, che funziona, cambia solo posto. Un controllo prima di uscire con modifiche non salvate.
- B. Pagina che salva ogni campo uscendone, come i riquadri dei preset: più «pagina», ma errori campo per campo, la foto a parte e il prodotto nuovo da creare prima col nome. Più lavoro e più fragile.
- Pannello laterale al posto della finestra: scartato, il proprietario ha chiesto una pagina e le statistiche di dopo vogliono spazio.

## Come è fatta

- **Indirizzi**: `routes/dispensa/nuovo.tsx` e `routes/dispensa/prodotto.$id.tsx`, sotto il layout `/dispensa`: il `DispensaProvider` resta montato, tornando alla tabella non si rilegge niente. Tema Dispensa da `themeForPath`, già per prefisso. Titolo della scheda del browser: «Nuovo prodotto · Dispensa · Risparmio Casa», «Modifica prodotto · Dispensa · Risparmio Casa».
- **Testata**: `BackLink` «Torna alla Dispensa», poi il titolo (h1): «Nuovo prodotto», oppure il titolo del prodotto salvato (`productTitle`, non cambia mentre si scrive); sotto la spiegazione di oggi, «Una riga del foglio: serve solo il nome, il resto quando lo sai.»
- **Tre riquadri** (`Card`, titolo h2):
  - «Il prodotto»: Nome, Marca, Foto.
  - «Confezione e prezzo»: Quantità per confezione, Unità (coi suggerimenti), Prezzo (€), Negozio.
  - «In dispensa»: Sezione, Qualità o risparmio, Come la conti, Extra.

  Da `lg` due colonne: a sinistra «Il prodotto», a destra gli altri due uno sopra l'altro; sotto `lg` una colonna. Spaziature come da CLAUDE.md.
- **Barra in fondo**, ferma in basso mentre si scorre (`sticky`): «Annulla» e «Salva» (spento ma raggiungibile finché manca il nome o un numero è sbagliato: `focusableWhenDisabled` + `aria-disabled:opacity-50`). Il messaggio «Prodotto non salvato: …» resta lì sopra, come oggi.
- **Dopo «Salva»**: si torna alla tabella. Se la pagina l'ha aperta la Dispensa si torna indietro nella cronologia, altrimenti si va a `/dispensa` sostituendo l'indirizzo, come «← Prodotti» nelle Offerte. Il fuoco va sul nome del prodotto nella sua riga, portata in vista. Un avviso dice «Salvato «X».», o «Aggiunto «X».» per un prodotto nuovo. Se la foto non va: il prodotto resta, e l'avviso di oggi lo dice. Per sapere quale riga, `saveProduct` restituisce anche l'id del prodotto.
- **«Annulla»**: si torna allo stesso modo, senza chiedere. Il fuoco va sul nome del prodotto, o su «Nuovo prodotto» se si stava creando.
- **Modifiche non salvate**: ci sono quando un campo o la foto sono diversi da come la pagina li ha aperti. Uscendo in un altro modo («Torna alla Dispensa», un link dell'intestazione, indietro del browser), una finestra di conferma: «Uscire senza salvare?», «Le modifiche a questo prodotto si perdono.», con «Resta» ed «Esci senza salvare». Ricaricando o chiudendo la scheda c'è l'avviso del browser. Dopo «Salva» o «Annulla» niente conferma.
- **Riga della tabella**: il nome del prodotto (tabella larga e righe compatte) diventa un link alla sua pagina. «Modifica» nel menu ⋯ porta alla pagina. «Nuovo prodotto» diventa un link a `/dispensa/nuovo` con l'aspetto del pulsante.
- **Stati della pagina**: mentre si legge, «Caricamento…». Se la lettura fallisce, lo stesso messaggio della tabella. Un id che non c'è (prodotto eliminato, indirizzo sbagliato): «Questo prodotto non c'è più.» col `BackLink`. I campi prendono i valori la prima volta che il prodotto è disponibile; le riletture successive non sovrascrivono quello che si sta scrivendo.
- **Codice**: `ProductDialog` sparisce. Il modulo diventa `ProductForm` in `features/dispensa/components/`, con `readNumber`, `productBody` e `NumberField` che lo accompagnano. La pagina monta `ProductForm`.

## Scelte mie (da controllare)

- La foto sta una volta sola, nel riquadro «Il prodotto». Nell'abbozzo era anche in testata: sarebbe la stessa foto due volte.
- «Annulla» non chiede conferma: è già la scelta esplicita di lasciare le modifiche.
- Il titolo in testata è quello salvato, non quello che si sta scrivendo.

## Al costruttore

- Il meccanismo per passare il fuoco alla riga dopo il ritorno (contesto del `DispensaProvider`, stato della cronologia…).
- Il blocco dell'uscita con TanStack Router (`useBlocker` o equivalente nella versione installata).
- Gli e2e: `dispensa-prodotti`, `dispensa-foto` e `dispensa-scorte` usano la finestra e vanno portati sulla pagina. Nuovi test per: link dal nome, apertura diretta dell'indirizzo, conferma con modifiche non salvate, fuoco al ritorno, id che non c'è. Il CLAUDE.md, sezione Dispensa, va aggiornato.
