# Scheda Volantini per insegna — design

Approvato dal proprietario il 2026-12-23 ("si, vai").

## Perché

La scheda Volantini è un elenco lungo: con i dati veri 32 volantini attivi, una riga ciascuno con la
copertina, circa 2.000 px. Vengono da 12 insegne (Spazio Conad 7, Ipercoop 6, Conad Superstore 5, le
altre 1–4) e quasi tutti sono letti e non chiedono niente. Il proprietario non sa dire cosa ci
cerca di solito: la soluzione deve accorciare la pagina senza nascondere nulla, e funzionare come
le Offerte, che hanno già due riquadri.

## Approcci considerati

1. **Due riquadri come le Offerte (scelto).** A sinistra le insegne col numero di volantini, a
   destra i volantini di quella scelta. Corto (12 righe + al più 7), regge altre insegne, stesso
   gesto delle Offerte.
2. Di partenza solo quelli che chiedono qualcosa (coda, errori, saltati), i letti a un clic.
   Pagina spesso quasi vuota, ma per sfogliare serve un clic in più.
3. Solo righe più basse o tabella che scorre dentro un riquadro: il più piccolo, ma resta un elenco
   lungo.

Il proprietario non ha preferenze ("non ne ho idea"): scelta mia, la 1, poi approvata.

## Cosa si vede

- **Sopra, invariati:** i filtri per stato (Tutti / Letti / Saltati, non spesa / Da leggere /
  Scaduti, coi numeri), "Cerca volantini nuovi", "Leggi i N nuovi", l'ultima ricerca automatica,
  gli errori, la riga della coda. I numeri dei filtri e "Leggi i N nuovi" contano **tutte** le
  insegne (non c'è più un negozio scelto che li restringa).
- **Il menu "Tutti i negozi" sparisce:** lo sostituisce l'elenco a sinistra.
- **A sinistra (da `lg`):** le insegne dei volantini che passano il filtro di stato, in ordine
  alfabetico, col logo, il nome e quanti volantini (con il filtro). Un'insegna senza volantini col
  filtro non c'è. Accanto al numero un segno se un suo volantino non scaduto è in errore (pallino
  rosso) o in lettura o in coda (icona che gira, ferma con movimento ridotto); per i lettori di
  schermo lo dice a parole. Conad, Conad City e Conad Superstore sono insegne diverse (chiave:
  `retailerSlug`, o il nome se manca).
- **A destra:** titolo dell'insegna (logo, nome, "N volantini"), poi i suoi volantini: in tabella
  Volantino (miniatura e titolo-link), Fino al (ordinabile), Prodotti, Stato, azione; la colonna
  Negozio non c'è più. Ordine di partenza per scadenza, senza scadenza dopo, scaduti in fondo
  (`sortFlyers`).
- **L'insegna scelta sta nell'indirizzo** (`?scheda=volantini&gruppo=<chiave>`), come il gruppo
  delle Offerte: ricaricando la si ritrova. Sul computer senza scelta, o se quella scelta sparisce
  (filtro, volantini cancellati), si vede la prima.
- **Sotto `lg`:** come le Offerte. Prima l'elenco delle insegne (con la freccia), poi i volantini
  al suo posto con "← Negozi" (nome per i lettori di schermo "Torna ai negozi") o il tasto indietro
  del telefono; il fuoco torna sull'insegna aperta; aperta da un tocco, il fuoco va al titolo.
  Le righe compatte perdono la riga del negozio: sotto il titolo "fino al 24/12 · 292 prodotti".

## Come

- L'elenco a sinistra, la disposizione in due riquadri (o uno alla volta) e la testata del
  riquadro destro (ritorno, titolo, conteggio) si estraggono da `offerte/OffersTable.tsx` in
  componenti comuni e li usano entrambe le schede: un solo posto per fuoco, ritorno e
  "si vede la prima". Le Offerte non cambiano comportamento (la loro suite e2e lo garantisce).
- Il passaggio nell'indirizzo è quello delle Offerte (`showGroup` / `backToGroups` della route),
  che deve tenere `scheda` quando non è Offerte.
- Le insegne in elenco si ricavano con una funzione pura in `lib/flyers.ts`, con test.

## Non obiettivi

- Niente insegna "Tutte" a sinistra: rifarebbe l'elenco lungo.
- Niente cambiamenti alla coda, alle azioni dei volantini, ai filtri per stato.
- Niente ricordo dell'insegna scelta oltre l'indirizzo.

## Lasciato a chi costruisce

Nomi dei componenti comuni e dove stanno; testo esatto per i lettori di schermo dei segni; come
adattare i test e2e esistenti della scheda (aprire l'insegna prima di cercarne le righe).
