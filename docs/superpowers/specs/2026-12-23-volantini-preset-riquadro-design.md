# Negozi e prodotti si gestiscono nel riquadro del preset — design

Bozza del 2026-12-23, da approvare.

## Perché

Il proprietario non è contento di come si gestiscono i prodotti dei preset:

- per rifinire un prodotto bisogna toccare la sua pillola, e non si capisce che si può;
- si aggiunge scrivendo il nome in un campo e premendo Invio, e il resto (cosa cercare, prezzo
  massimo, categoria) si sistema dopo, sempre toccando la pillola;
- nel riquadro del preset i prodotti si gestiscono, i negozi no: si cambiano solo da "Modifica",
  nella finestra, dove ci sono di nuovo anche i prodotti. Una via di mezzo che non vuole.

Vuole: aggiungere un prodotto con **una finestra che chiede subito tutto**, da qualunque posto
(niente più campo "scrivi e premi Invio"); azioni che si vedono; negozi e prodotti gestiti **allo
stesso modo e nello stesso posto**.

## Approcci considerati

1. **Tutto nel riquadro (scelto dal proprietario).** Il riquadro di ogni preset nella pagina Preset
   è il posto dove si cambiano negozi e prodotti, con salvataggio immediato e "Rimettilo" per quello
   che si toglie. La finestra del preset resta solo per il nome.
2. Tutto nella finestra del preset: il riquadro diventa un riassunto; nella finestra nome, negozi e
   prodotti, e l'aggiunta di un prodotto apre una seconda finestra sopra la prima. Un Annulla per
   tutto, ma finestre annidate, e la categoria si salva comunque subito. Scartato.

## Cosa si vede

### Il riquadro del preset (pagina `/volantini/preset`)

```
Discount                                  Rinomina  Duplica  Elimina
Negozi    [Aldi ×] [Eurospin ×] [Lidl ×] [MD ×]   + Aggiungi negozi
Prodotti  (cat) latte    cerca «latte -soia» · fino a 1,50 €   Modifica  ×
          (cat) pasta                                           Modifica  ×
          + Aggiungi un prodotto
```

- In testa il nome e **Rinomina** (al posto di "Modifica"), **Duplica**, **Elimina** (come oggi:
  rosso, conferma in un `AlertDialog`).
- **Negozi**: una pillola per negozio (logo e nome) con la × "Togli Aldi", poi il pulsante
  **"Aggiungi negozi"**. Senza negozi c'è solo il pulsante. Togliere salva subito; sotto compare
  "Tolto «Aldi». Rimettilo", come oggi per i prodotti. Un negozio che nessun altro preset usa esce
  dalla coda (lo fa già il server, `dequeueRetailers`); "Rimettilo" lo riaggiunge e, se la ricerca
  automatica è accesa, lo si cerca di nuovo (anche questo c'è già, `retailersAdded`).
- **Prodotti**: un elenco, una riga per prodotto nell'ordine in cui sono salvati: il segno della
  categoria (se c'è), il nome, e in piccolo cosa cerca (solo se è diverso dal nome) e "fino a
  1,50 €" (se c'è). In fondo alla riga, sempre visibili, **"Modifica"** (apre la finestra del
  prodotto) e la × "Togli latte" (salva subito, con "Rimettilo"). Sotto l'elenco il pulsante
  **"Aggiungi un prodotto"**. Il nome non si tocca per modificare: l'azione è il pulsante.
- Senza prodotti c'è solo "Aggiungi un prodotto".
- **Preset con tanti prodotti** (scelta mia, come le Offerte che oltre le prime 10 voci mostrano
  le altre a richiesta): si vedono le prime 10 righe e sotto **"Mostra tutti i N prodotti"** /
  **"Mostra meno"** (non si ricorda). "Aggiungi un prodotto" e "Rimettilo" stanno sempre sotto
  l'elenco, visibili; un prodotto appena aggiunto oltre la decima riga apre l'elenco intero, così
  si vede.

### La finestra del prodotto (nuova, per aggiungere e per modificare)

- Titolo "Nuovo prodotto" oppure "Modifica «latte»".
- Campi, gli stessi dell'editor di oggi: **Nome**, **Cosa cercare**, **Prezzo massimo**,
  **Categoria**. Sotto, la regola in parole e quante offerte trova nei negozi del preset (oggi già
  così).
- Aggiungendo, "Cosa cercare" segue il nome finché non lo si cambia (chi scrive solo il nome
  ottiene quello che ottiene oggi col campo e Invio).
- Un nome che il preset ha già non va (stesso messaggio di oggi, `NAME_TAKEN`); lo stesso nome in
  un altro preset sì.
- In fondo **Annulla** e **Aggiungi** (nuovo) o **Salva** (modifica). Niente "Togli" nella
  finestra: c'è la × sulla riga. Niente link "Gestisci le categorie…": le categorie si gestiscono
  dall'intestazione (scelta mia, coerente con la richiesta precedente).
- La categoria si salva con Aggiungi/Salva, per nome, e vale in tutti i preset (come oggi).
- **Dalle Offerte** la stessa finestra ha in cima il menu **"Preset"** (solo con due o più preset;
  di partenza quello del filtro, altrimenti il primo in ordine alfabetico); il nome si controlla e
  l'anteprima conta nei negozi del preset scelto.

### La finestra "Aggiungi negozi" (nuova)

- Titolo "Negozi di «Discount»". Dentro, il selettore di oggi (i negozi scelti con la ×, la
  ricerca, gli iper e supermercati suggeriti, "N insegne, aggiornate il … · Aggiorna") e l'avviso
  "Leggo i volantini di tutte le insegne dei preset (ora N): ogni insegna in più allunga la
  lettura dei volantini nuovi."
- **Annulla** e **Salva**: si salva tutta la scelta insieme. Il fuoco parte dalla ricerca.

### La finestra del preset

Solo il nome: **"Nuovo preset"** (pulsante "Crea") e **"Rinomina «Discount»"** (pulsante
"Salva"), con il controllo di oggi sul nome (vuoto, già usato). Creato un preset, il suo riquadro
compare vuoto e il fuoco va sul suo "Aggiungi negozi" (scelta mia: è il primo passo che serve).

### Offerte

Al posto del campo "Aggiungi un prodotto" col menu del preset e del suggerimento sotto, un
pulsante **"Aggiungi un prodotto"** che apre la finestra del prodotto col menu "Preset". Aggiunto
il prodotto, un avviso "Aggiunto «latte» a Discount." (le Offerte lo cercano da sole). Senza preset
il pulsante non c'è (c'è già "Crea il primo preset").

## Cosa sparisce

- Il campo "Aggiungi un prodotto" con Invio, nel riquadro e nelle Offerte, e i suggerimenti "Scrivi
  e premi Invio…".
- Le pillole dei prodotti da toccare e il loro popover (`RuleBar`, `RuleChip`): il modulo
  dell'editor (`RuleEditor`) passa nella finestra del prodotto.
- Negozi e prodotti dentro la finestra del preset.

## Obiettivi, non obiettivi

- Obiettivi: ogni azione su negozi e prodotti si vede ed è in un posto solo, il riquadro;
  l'aggiunta di un prodotto chiede tutto subito, uguale ovunque.
- Non obiettivi: riordinare i prodotti, azioni su più prodotti insieme, cambiare API o dati, le
  note e i filtri per preset di Offerte e Volantini, la pagina Categorie.
- Da evitare: azioni nascoste (toccare un testo per modificarlo), un secondo posto dove cambiare la
  stessa cosa, campi che aggiungono con Invio.

## Vincoli

- Spazi a multipli di 4 px, componenti shadcn dai wrapper `@rc/ui`, `Dialog`/`AlertDialog` di Base
  UI come le altre finestre; i ritorni con `BackLink`.
- Nessuna modifica al server né al DB: i preset si salvano interi con `PUT /presets` come oggi.
- La sezione Volantini di `CLAUDE.md` va aggiornata (oggi parla di "Gestisci le categorie…"
  nell'editor del prodotto e di negozi e prodotti nella finestra del preset).
- I test e2e che aggiungono o rifiniscono prodotti scrivendo nel campo o toccando le pillole vanno
  riscritti sulla finestra, coprendo gli stessi comportamenti: nome già usato, cosa cercare,
  esclusioni, prezzo massimo, categoria (anche rinominando), anteprima, togliere e rimettere,
  aggiunta dalle Offerte nel preset del menu.

## Lasciato a chi costruisce

- La disposizione delle righe dei prodotti e delle azioni sul telefono (purché si vedano).
- Dove torna il fuoco dopo ogni finestra (al pulsante che l'ha aperta, se c'è ancora).
- Come si divide il codice tra finestra del prodotto, editor e riquadro.
