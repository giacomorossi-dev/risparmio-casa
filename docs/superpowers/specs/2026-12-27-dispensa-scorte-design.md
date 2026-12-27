# Dispensa — scorte a pezzi o a occhio, e la spesa che riempie la dispensa

Data: 2026-12-27. Approvato dal proprietario («costruiamo, poi aggiustiamo») sul piano in quattro passi; qui
i passi 2–4 (il primo erano i mattoncini di Volantini).

## Cosa ha detto il proprietario

- Una voce della dispensa può essere specifica («latte in brick da 1 l Parmalat») o generica («latte»).
- Sul volantino ci sono N varianti: l'unicità manca sempre. Si risolve quando si fa la spesa: chiusa la lista,
  per ogni prodotto si sceglie la voce della dispensa da aumentare. Con un collegamento, se la marca non
  interessa, 2 latte Conad + 2 Parmalat fanno +4 su «latte».
- Si conta **sempre a unità** (pezzi, confezioni), non a litri o chili.
- Nessuno sottrae le scorte, almeno sul cibo (sui detersivi è più facile): per ogni voce si sceglie se tenerla
  **a pezzi** (precisa) o **a occhio** (finito, poco, medio, tanto).
- Il consumo dedotto da quanto spesso si compra non è affidabile: si compra quando c'è l'offerta. Quindi
  niente previsioni di consumo.

## Passo 2 — la Dispensa: a pezzi o a occhio

- Ogni voce ha un modo: **a pezzi** (di partenza) o **a occhio**. Si sceglie nella finestra della voce.
- A pezzi: il numero di pezzi in casa (la somma dei carichi meno gli scarichi, come oggi), con **−1** e **+1**
  sulla scheda, subito, senza finestra. La finestra per un carico con negozio e opzione resta per chi la vuole.
- A occhio: quattro livelli **Finito / Poco / Medio / Tanto**, scelti con un clic sulla scheda (un gruppo di
  quattro pulsanti, quello scelto acceso). Ogni scelta segna la data del controllo.
- **Da controllare**: le voci a occhio non controllate da più di 3 settimane (*scelta mia*: abbastanza per non
  diventare una seccatura) stanno in cima, in un riquadro loro, con i livelli a portata di clic e «Va bene
  così», che conferma il livello e sposta la data. Il riquadro c'è sempre: vuoto, dice che è tutto a posto.
- Una voce a pezzi con 0 pezzi è **finita**, con 1 è **poca** (*scelta mia*: la stessa scala delle voci a
  occhio, così «ti serve» vale per tutte).
- Cambiando modo i dati dell'altro modo restano (i movimenti, il livello): tornando indietro si ritrovano.

## Passo 3 — dalla spesa alla dispensa

- Dopo «Ho fatto la spesa» (non nelle chiusure d'obbligo dei volantini scaduti), se ci sono acquisti si apre
  «Metti in dispensa»: una riga per acquisto, col nome dell'offerta e la quantità, e un menu con la voce della
  dispensa (o «Non metterlo»). Accanto, cosa succederà: «+2 pezzi» o «→ Tanto».
- Il menu parte dalla voce collegata al prodotto del preset da cui viene l'acquisto (il suo `query`, per nome:
  `productKey`). La prima volta non c'è: si sceglie, e la scelta resta collegata per le volte dopo. Due
  acquisti con lo stesso collegamento si sommano (2 Conad + 2 Parmalat = +4 su «latte»).
- Dal menu si può anche creare una voce nuova col nome del prodotto del preset (a pezzi).
- «Metti in dispensa» fa i carichi (un movimento per voce a pezzi; le voci a occhio vanno a **Tanto**) e salva
  i collegamenti; «Salta» chiude senza toccare niente. *Scelta mia*: un passo dopo la chiusura e non dentro la
  stessa finestra, così la chiusura della spesa resta com'è e la dispensa si può saltare.

## Passo 4 — le Offerte sanno cosa c'è in dispensa

- Nelle Offerte, raggruppando per prodotto, il gruppo di un prodotto collegato dice cosa c'è in dispensa
  («in dispensa: 3 pezzi», «in dispensa: tanto») e, se è finito o poco, **ti serve**, a parole e con un
  segno, anche nell'elenco a sinistra.

## Come si salva

- `dispensa_products`: `tracking` (`pieces` | `level`, di partenza `pieces`), `level` (0–3, null finché non lo
  si sceglie), `level_checked_at`.
- `dispensa_links`: per utente, la chiave del prodotto del preset (`productKey`) → la voce della dispensa
  (cascade se la voce si cancella).
- API: `PATCH /api/dispensa/products/{id}` accetta `tracking` e `level` (la data la mette il server, anche
  quando il livello è lo stesso: è la conferma); `GET /api/dispensa/links` (li scrive solo lo stock-in, per ora); `POST /api/dispensa/stock-in`
  fa i carichi della spesa e salva i collegamenti in una transazione.

## Fuori, per ora

- Prezzi e opzioni d'acquisto della Dispensa restano come sono (vedremo se servono ancora).
- Niente scarichi automatici né previsioni di consumo.
