# Preset in una sezione loro, offerte di tutti i preset — design

Bozza del 2026-12-23, da approvare.

## Perché

Oggi il preset si sceglie, si crea e si modifica nel riquadro "Cosa cerco" in cima alle Offerte, e
le Offerte cercano solo nel preset scelto. Ma il preset riguarda tutta la pagina: la scheda
Volantini mostra le insegne di tutti i preset (la coda le legge tutte). Il proprietario vuole i
preset come cosa a sé, con una sezione loro, e nelle Offerte e nei Volantini il riferimento al
preset di ciò che si vede, più un filtro. Ha scelto di vedere **tutti i preset insieme**.

Da oggi ci sono due preset (creati il 2026-12-23 su richiesta del proprietario, per avere subito
dati veri): **Supermercati** (Ipercoop, Coop, Conad, Conad Superstore, Conad City, Spazio Conad;
italpizza, lavastoviglie, gelato) e **Discount** (Aldi, Eurospin, Lidl, MD; latte, pasta, caffè).

Richiesta in più del proprietario: un avviso che più insegne si scelgono, più la lettura dei
volantini è lenta.

## Approcci considerati

Per le Offerte con più preset:

1. **Tutti insieme, con riferimento e filtro (scelto dal proprietario).** Di partenza le offerte di
   tutti i preset; ogni prodotto dice in piccolo il suo preset; un filtro restringe a uno.
2. Un preset alla volta, scelto da un menu. Più vicino a oggi, ma per confrontare due preset
   bisogna passare dall'uno all'altro. Scartato.

Per la sezione dei preset (scelta mia):

1. **Una pagina sua, `/volantini/preset`, come le Categorie (scelta).**
2. Una quinta scheda: sul telefono Offerte / Volantini / Lista / Acquisti sono già al limite.
3. Solo la finestra di oggi, aperta da un menu: non è "una sezione sua".

## Cosa si vede

### La pagina Preset (`/volantini/preset`)

- Ci portano un link **"Preset"** nella riga sotto il titolo "Volantini" (accanto a "Sei qui"),
  visibile da tutte le schede, e "Gestisci i preset" nelle Offerte. In cima "Torna a Volantini",
  come le Categorie. Oggi `/volantini/preset` rimanda a `/volantini`: diventa la pagina.
- In cima **"Nuovo preset"** (la finestra `PresetEditor` di oggi).
- Un riquadro per preset, in ordine alfabetico, come il "Cosa cerco" di oggi: il nome, poi
  **Modifica**; sotto le righe **Negozi** (loghi e nomi) e **Prodotti** (la `RuleBar` di oggi:
  le pillole, "Aggiungi un prodotto", il tocco che rifinisce la regola, con l'anteprima che conta
  le offerte nei negozi **di quel preset**) e il link alle Categorie.
- **La finestra del preset resta com'è oggi** (scelta mia, per non togliere nulla): nome, negozi,
  prodotti, Duplica, Elimina con la sua conferma. Cancellare un preset si fa solo da lì: un
  secondo modo, con un'altra conferma, sul riquadro sarebbe un doppione. L'anteprima delle regole
  nella finestra conta le offerte nei negozi della bozza (oggi c'è solo per il preset attivo).
- Senza preset: un invito a crearne uno.

### L'avviso sulla lentezza

Nella finestra del preset, sotto i negozi scelti, sempre visibile, piccolo:
"Leggo i volantini di tutte le insegne dei preset (ora N): ogni insegna in più allunga la lettura
dei volantini nuovi." (N = insegne diverse di tutti i preset, contando quelle della bozza al posto
di quelle salvate del preset che si modifica.)

### Offerte

- **Il riquadro "Cosa cerco" non c'è più.** Al suo posto una riga sola: il campo **"Aggiungi un
  prodotto"** e, con due o più preset, un menu **"in <preset>"** (di partenza il preset del
  filtro, se ce n'è uno, altrimenti il primo in ordine alfabetico); poi i link "Gestisci i
  preset" e "Categorie". Rifinire una regola si fa nella pagina Preset.
- **La ricerca guarda tutti i preset:** ogni prodotto nei negozi del suo preset. Lo stesso prodotto
  (stesso nome, `productKey`) in due preset è una voce sola, con le offerte dei negozi di
  entrambi, anche se nei due preset le parole della regola sono diverse: il nome è l'identità,
  come per le categorie (scelta mia).
- **Una ricerca per preset** (scelta mia): l'API dice di ogni prodotto trovato solo il nome della
  regola, quindi una richiesta unica con tutti i negozi e tutte le regole non saprebbe di quale
  preset è una riga, e due regole con lo stesso nome si confonderebbero. Il sito manda una
  richiesta per preset (pochi: di solito 1–3), insieme, e unisce le risposte, sapendo di ogni
  offerta il preset da cui viene. Una sola che fallisce fa fallire la ricerca, come oggi.
- **Il riferimento:** con due o più preset, nell'elenco a sinistra sotto il nome di ogni prodotto,
  piccolo e chiaro, il suo preset (o i suoi, "Supermercati, Discount"). Raggruppando per negozio,
  i preset dell'insegna. Per categoria nessuno (una categoria attraversa i preset).
- **Il filtro:** con due o più preset, nella barra dei filtri un menu **"Preset: Tutti"** (come
  "Negozi"): scelto un preset si vedono solo i suoi prodotti nei suoi negozi. Non si ricorda,
  come gli altri filtri.
- "Offerte di N volantini della spesa già letti" e i messaggi quando non si può cercare
  (`searchBlocker`) parlano di tutti i preset: nessun preset, nessun negozio, nessun prodotto,
  nessun volantino letto.
- Il preset attivo (`activePresetId`) non si sceglie più: l'interfaccia non lo usa; resta nel DB.

### Volantini

- Con due o più preset, nell'elenco delle insegne sotto il nome di ognuna, piccolo e chiaro, i
  preset in cui sta.
- Con due o più preset, accanto ai filtri per stato un menu **"Preset: Tutti"**: scelto un preset,
  tutta la scheda guarda solo le sue insegne (elenco, numeri dei filtri per stato, "Leggi i N
  nuovi"). La coda e l'ultima ricerca automatica restano di tutte.

### Non cambiano

Lista della spesa, Acquisti, la pagina Categorie (i prodotti dei preset, uno per nome), l'API (la
ricerca per preset usa quella di oggi).

## Non obiettivi

- Niente preset nella Lista o negli Acquisti.
- Niente ricordo del filtro per preset.
- Niente ordine dei preset diverso dall'alfabetico.

## Lasciato a chi costruisce

Nomi e file dei componenti (riusando `SearchSetup`/`RuleBar`/`PresetEditor`); come portare il
riferimento nell'elenco comune (`PaneItem`); testi esatti dei vuoti; come unire le risposte delle
ricerche per preset (lo stesso volantino può tornare da due preset).
