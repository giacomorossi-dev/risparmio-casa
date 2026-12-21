# Volantini: dal preset alla spesa — design

Data: 2026-12-20 · Stato: approvato ("parti pure con tutto, poi nel caso aggiustiamo")

## Obiettivo

Volantini serve a **frugare nei volantini delle catene preferite per trovare i
prodotti che interessano**, e a fare la spesa con quello che si è trovato. Oggi
funziona, ma il flusso è a pezzi: i risultati stanno sotto 30 righe di
volantini, il preset si modifica con una procedura in tre passi, la lista della
spesa è una sola e quando la si svuota non resta niente.

Il proprietario vuole un flusso intero, in quest'ordine:

1. **Preset**: un gruppo di insegne preferite e di prodotti semplici da cercare
   ("pizza", "gelato"), eventualmente con un prezzo massimo. Non prodotti
   precisi: "la pizza Italpizza si scrive in modi diversi in volantini diversi,
   quindi non può essere un prodotto univoco".
2. **Scansione automatica**: ogni giorno cerca i volantini nuovi delle insegne e
   li legge.
3. **Rifinitura**: si guardano i prodotti trovati, si filtrano per nome,
   insegna e scadenza, e si escludono quelli che non interessano ("pizza
   Buitoni mi fa schifo e non la voglio vedere").
4. **Lista della spesa per insegna**: tutti i prodotti scelti dai volantini
   attivi di quell'insegna, così al Conad City si ha tutto sotto mano ("se no
   rischio di scordarmi qualche volantino e doverci tornare").
5. **Acquisti**: chiudendo la lista si segna cosa si è preso, quanti e a che
   prezzo. Gli acquisti restano nello storico, per confrontarli con le offerte
   future e, più avanti, per fare statistiche ("dobbiamo essere bravi a salvare
   tutti i dati che sono disponibili").

Il prototipo `/prova-volantini` (ramo `feat/volantini-ux`) ha provato la parte
3 con i dati veri; questo documento ne tiene ciò che ha funzionato.

## Obiettivi, non obiettivi, cose da evitare

Obiettivi:

- Un posto solo per le offerte, con i risultati in alto.
- Regole di ricerca componibili, semplici da scrivere e da capire, che
  coprano anche le esclusioni.
- Liste della spesa per insegna e uno storico degli acquisti con prezzo,
  quantità e data.
- Volantini nuovi cercati e letti da soli, ogni giorno.

Non obiettivi (per ora):

- Avvisi: verranno più avanti, per email. Per ora si vede tutto aprendo l'app.
- Statistiche e suggerimenti: si salvano i dati, l'analisi viene dopo.
- Storico dei prezzi dei volantini: "mi interessa tracciare gli acquisti, non
  l'andamento del prodotto nel tempo".
- Riconoscere lo stesso prodotto fra catene diverse in modo affidabile.

Da evitare:

- Un "prodotto migliore" fra cose diverse: "pizza" raccoglie prodotti diversi,
  e chiamare migliore il più economico confronta formati e marche diverse. Il
  prototipo lo faceva ed è stato scartato.
- Sintassi che dà errori o nasconde offerte senza che ci si accorga.
- Cancellare volantini già letti senza motivo: rileggerli costa minuti di
  modello.

## Misure che hanno deciso il design (20/12)

Sui dati veri del DB di sviluppo: 22 volantini letti con prodotti, 3.764
prodotti, meno di 1 MB.

- **Lo stemming italiano di Postgres unisce parole diverse**: "gelato", "gelati"
  e "gel" diventano tutti `gel`; "burro" e "burrata" diventano `burr`. Cercando
  "gelato" trova il gel L'Oréal, il gel anticalcare Calgon e il deodorante per
  ambienti in gel; cercando "burro" trova la burrata.
- **Il confronto di oggi è su pezzi di parola**: "gelato" trova "surgelato"
  (calzone Schär, misto mare Findus). Su "gelato" erano 11 risultati, di cui 8
  surgelati.
- **Confronto a inizio parola, senza accenti e maiuscole**: gelato 3 prodotti,
  burro 21, la regola delle pizze (`pizza or italpizza or regina -buitoni`) 24.
  Tutti giusti. In Postgres, su tutti i prodotti senza indice: 10 ms.
- **Stesso prodotto in più insegne**: con "stessi numeri (formato, pezzi,
  grammi) e lettere quasi uguali" (coefficiente di Dice sulle coppie di
  lettere ≥ 0,82) le capsule Pril dei tre Conad finiscono insieme anche quando
  il modello ha letto "DETERSIGIVO"; le pizze Italpizza 24x38 e 26x38 restano
  separate; 75 righe "panettone" diventano 39 prodotti.
- **Prezzi letti male**: nel volantino Conad "Buone Feste" (pag. 18 e 23) la
  pagina della raccolta punti ("1 pezzo 1 Superbollino") dà prezzi di 1,00 €.
  Non si corregge qui; il prezzo pagato si corregge a mano quando si chiude la
  lista.

## Parte 1 — Regole di ricerca e pagina Offerte

### Le regole

Ogni prodotto del preset diventa una **regola**:

- **nome**: quello che si vede come titolo dei risultati e che si salva negli
  acquisti ("pizza");
- **espressione**: cosa cercare (`pizza or italpizza or regina -buitoni`);
- **prezzo massimo**, facoltativo.

Aggiungendo un prodotto si scrive solo il nome ("pizza"): l'espressione parte
uguale al nome e si rifinisce dopo. Le regole salvate oggi (`{ name, maxPrice }`)
valgono come regole con l'espressione uguale al nome: nessuna migrazione dei
dati. Il vecchio `burro,4` sparisce: il prezzo massimo ha il suo campo.

### La sintassi

È quella dei motori di ricerca, la stessa che Postgres chiama *websearch*:

| Scrivi | Trova |
|---|---|
| `pizza` | i nomi con una parola che comincia per "pizza" |
| `pizz` | pizza, pizze, pizzeria |
| `pizza margherita` | i nomi con entrambe le parole, in qualunque ordine |
| `pizza or italpizza or regina` | i nomi con almeno una delle tre |
| `pizza -buitoni` | le pizze senza la parola "buitoni" |
| `"pizza margherita"` | le due parole una dopo l'altra |
| `gelato` | gelato, gelati no (serve `gelat`); "surgelato" no |

Regole:

- Ogni parola vale **dall'inizio di una parola del nome**. Maiuscole e accenti
  non contano ("caffe" trova "Caffè"). Separano le parole tutti i caratteri che
  non sono lettere o cifre.
- Le parole separate da spazio devono esserci tutte; `or` (anche `OR`) separa
  le alternative e lega meno dello spazio, come in Postgres:
  `pizza margherita or regina` = (pizza e margherita) oppure regina.
- `-parola` o `-"frase"` esclude, per tutta la regola: `pizza or regina -buitoni`
  non trova né le pizze né le regine Buitoni (come lo dice il proprietario:
  "contiene pizza, italpizza o regina ma non buitoni").
- Niente parentesi né altri operatori; la punteggiatura che non è sintassi si
  ignora; una virgoletta non chiusa vale fino alla fine.
- **Non dà mai errori.** Un'espressione senza nessuna parola da cercare (vuota,
  o solo esclusioni) non trova niente, e l'editor lo dice.
- Prezzo massimo: passano le offerte con prezzo minore o uguale; con un massimo,
  le offerte senza prezzo non passano (come oggi).
- Un prodotto che soddisfa più regole compare sotto ognuna, ciascuna col suo
  prezzo massimo (oggi vince la prima, anche quando il suo massimo lo esclude).

### Dove gira

Un interprete della sintassi e un confronto scritti in TypeScript in
`@rc/dc/model` (usabile dal browser), con test: `parseRule(espressione)`,
`matchesRule(nomeProdotto, regola)` e una descrizione in chiaro per
l'interfaccia ("trova pizza, italpizza o regina; esclude buitoni"). La ricerca
dell'API (`flyers.search` → `filterProducts`) li usa al posto di `matches` e
`normalizeQueries` di oggi.

Perché non in Postgres: i prodotti cercabili sono solo quelli dei volantini
attivi (la pulizia li cancella 7 giorni dopo la scadenza, e non teniamo uno
storico dei prezzi), quindi restano qualche migliaio. Filtrarli in TypeScript
costa pochi millisecondi, si prova senza DB, e lo stesso codice spiega la regola
nell'interfaccia. Se un giorno servisse cercare su molti più dati, la sintassi è
la stessa della ricerca a testo libero di Postgres (configurazione `simple`,
`unaccent`, prefissi, indice GIN), e si può spostare lì.

### La pagina

`/volantini` diventa una pagina sola con tre schede: **Offerte**, **Volantini**,
**Lista della spesa** (più **Acquisti** nella parte 2). Sostituisce Risultati,
Preset e Lista di oggi; `/volantini/importa` resta com'è. In alto: il titolo,
la località e, mentre la coda lavora, "Lettura 12/52, 3 in coda", che porta alla
scheda Volantini. Il prototipo `/prova-volantini` si toglie.

**Offerte** (dal prototipo, seconda versione):

- Riquadro "Cosa cerco" con tre righe etichettate:
  - **Preset**: menu a tendina, "Modifica", "Nuovo preset";
  - **Negozi**: logo e nome di ogni insegna del preset;
  - **Prodotti**: una pastiglia per regola con la ×, e un campo per aggiungerne
    ("Aggiungi un prodotto", Invio). Toccando una pastiglia si apre un piccolo
    editor: nome, espressione, prezzo massimo, la descrizione in chiaro e
    l'anteprima "trova 24 offerte" mentre si scrive.
- La ricerca riparte da sola a ogni modifica (250 ms dopo l'ultima), e i
  risultati precedenti restano a schermo finché arrivano i nuovi.
- Filtri sui risultati (li ha chiesti il proprietario): testo sul nome del
  prodotto; insegne (solo quelle con risultati); scadenza, "valide almeno fino
  al" un giorno scelto (le offerte senza scadenza passano sempre).
- Una sezione per regola: titolo, numero di prodotti. Dentro, i prodotti:
  - lo stesso prodotto in più insegne è una voce sola (regola delle misure
    sopra), con il nome scritto meglio (quello con meno maiuscole) e il prezzo
    al chilo o al litro quando il nome dice il formato;
  - una riga per insegna, la più economica se l'insegna lo ha in due volantini:
    insegna, titolo del volantino, "pag. N" (link alla pagina), "fino al 24/12",
    prezzo, pulsante **Aggiungi** / **In lista**;
  - il giallo solo sul prezzo più basso, e solo se lo stesso prodotto costa
    diverso in insegne diverse;
  - prodotti dal prezzo più basso; i primi 5 per regola e le prime 3 insegne
    per prodotto, il resto a richiesta.
- Sotto il riquadro: "Offerte di N volantini della spesa già letti", con
  "M ancora da leggere" che porta alla scheda Volantini.
- Prezzi in Barlow Condensed con cifre incolonnate (verificate: `tabular-nums`
  funziona); niente "migliore", niente cartellino.

**Volantini**: i volantini delle insegne di **tutti** i preset, perché la
coda li legge tutti e da qui li si deve poter vedere, annullare e rileggere; un
filtro per insegna restringe la griglia. Una griglia di copertine con logo e
nome dell'insegna su ognuna; filtri per stato (Tutti, Letti, Saltati non spesa, Da leggere, Scaduti,
ognuno solo se ce n'è); "Cerca volantini nuovi"; la barra della coda con il
volantino in lettura e Riprendi quando è ferma; su ogni copertina l'azione che
serve (Leggi, Annulla, Riprova, Leggi comunque). I saltati e gli scaduti in
grigio. Il livello di risorse (Basso, Medio, Alto) va nella pagina Impostazioni,
vicino a "Leggi solo i volantini della spesa".

**Editor del preset**: una finestra sola. Nome (unico); negozi scelti in alto
con la ×, sotto la ricerca e i suggerimenti "Iper e supermercati" (solo insegne
con negozi, non marche); le regole come nella scheda Offerte; in fondo Elimina
(con conferma sul posto), Duplica, Annulla, Salva.

**Lista della spesa** (in questa parte come oggi, raggruppata per insegna):
per ogni insegna le voci con la spunta "preso", il totale da spendere, Togli.

**Generale**: finestre, menu e popup aperti dalla pagina hanno il tema di
Volantini (oggi escono col verde del sito perché vanno in fondo alla pagina).
Inter, che `globals.css` dichiara ma nessuno carica, si carica in tutto il sito.

### L'aspetto

Visto dal proprietario sul prototipo (seconda versione, 20/12) e approvato con
il resto. Vale per tutta la pagina e per le parti 2 e 3.

- **Caratteri**: Barlow Condensed (600 e 700, `@fontsource/barlow-condensed`),
  il carattere stretto dei volantini, per il titolo, le schede, i titoli delle
  regole, i prezzi e i totali, in minuscolo normale; Inter per il resto,
  caricato in tutto il sito (`@fontsource-variable/inter`). Le cifre dei prezzi
  sono incolonnate (`tabular-nums`).
- **Colore**: `.theme-volantini` passa dal corallo a un rosso da volantino
  (chiaro `oklch(0.575 0.205 28)`, scuro `oklch(0.68 0.18 28)`, con `--accent`
  rosato tenue). Il giallo cartellino `#FEE252` solo sul prezzo più basso fra
  insegne e sull'etichetta "saltato". Gli altri colori li danno copertine e
  loghi.
- **Intestazione**: "Volantini" grande; sotto, volantini attivi, località e
  stato della coda; a destra, dal tablet in su, un ventaglio con le copertine
  dei volantini attivi (una per insegna, al massimo 7) che porta alla scheda
  Volantini. È l'unico elemento vistoso.
- **Offerte**: titoli delle regole grandi, logo dell'insegna su ogni riga,
  prezzi grandi; "In lista" in rosso tenue, non pieno. Sul telefono i negozi del
  riquadro "Cosa cerco" sono solo loghi (il nome resta per i lettori di schermo).
- **Volantini**: lo stato è un'etichetta sulla copertina (gialla i saltati,
  rossa la coda), la barra di lettura sul bordo della copertina; sui letti solo
  la scadenza.
- **Lista della spesa**: uno scontrino per insegna, col logo in testa, i puntini
  fino al prezzo, "Da spendere" in fondo e il bordo seghettato.
- **Movimento**: solo il numero della lista, che salta quando si aggiunge
  qualcosa (niente con `prefers-reduced-motion`).
- Finestre, menu e popup hanno il tema di Volantini anche se vanno in fondo
  alla pagina.

## Parte 2 — Liste per insegna e acquisti

### La lista di un'insegna

Una lista per insegna: Conad, Conad City, Conad Superstore e Spazio Conad sono
insegne diverse e hanno liste diverse. La lista di un'insegna sono le voci della
lista della spesa con quell'insegna, da tutti i suoi volantini attivi: non serve
una tabella nuova. Ogni voce tiene la scadenza del suo volantino.

### Chiudere una spesa

- **"Ho fatto la spesa"** (pulsante sulla lista dell'insegna): una finestra con
  le voci dell'insegna; per ognuna "preso" (già spuntato se lo si è segnato in
  negozio), quantità (1) e prezzo a pezzo (quello del volantino, modificabile).
  La data è oggi. Confermando:
  - le voci prese diventano acquisti e lasciano la lista;
  - le voci non prese si scartano se il loro volantino è scaduto, restano in
    lista se è ancora valido.
- **Chiusura d'obbligo**: aprendo Volantini, se ci sono voci di volantini
  scaduti (giorno di Roma), si apre la stessa finestra solo per quelle voci,
  un'insegna alla volta, e non si chiude senza confermare. La data di ogni
  acquisto è la fine del suo volantino. Le voci senza scadenza non la fanno
  scattare.
- Le voci non prese **non si salvano** (proprietario: "non ha valore").

### Gli acquisti

Una tabella nuova di acquisti, mai toccata dalla pulizia dei volantini. Per ogni
acquisto, tutto quello che si sa: data, insegna (slug e nome), titolo e
indirizzo del volantino, pagina, nome del prodotto come letto, nome della
regola, prezzo del volantino, prezzo pagato a pezzo, quantità (anche decimale,
per i prodotti a peso), quando è stato registrato.

Scheda **Acquisti**: le spese dalla più recente, cioè gli acquisti raggruppati
per giorno e insegna, con il totale; aprendone una si vedono le voci. Ogni
acquisto si può correggere (prezzo, quantità, data) o cancellare: i dati servono
puliti per le analisi future, e la chiusura d'obbligo può capitare di fretta.
Nessuna statistica per ora.

### Confronto con gli acquisti

Nella scheda Offerte, accanto a un'offerta che somiglia a una cosa già comprata
(stessa regola delle misure: stessi numeri, lettere quasi uguali), l'acquisto
più recente: "Il 22/12 da Conad City l'hai pagata 5,00 €", con la differenza
"+20%", "−10%" o "stesso prezzo" (prezzo dell'offerta contro prezzo pagato a
pezzo). Fra catene che scrivono il nome in modo diverso a volte non lo
riconoscerà: va bene così per ora.

## Parte 3 — Scansione automatica

L'operazione **"aggiorna i volantini"**: per la località salvata e le insegne di
tutti i preset, cerca i volantini su dc (come il `POST /scan` di oggi) e mette
in coda quelli nuovi, non scaduti e mai letti, come "Leggi i nuovi". Rispetta
"Leggi solo i volantini della spesa" e il livello di risorse.

Quali volantini mette in coda:

- quelli `idle` non scaduti, **tranne quelli annullati a mano**: Annulla li
  segna (colonna nuova su `volantini_flyers`), così la scansione non li riporta
  in coda ogni notte; "Leggi" a mano toglie il segno;
- quelli in `error`, che si riprovano a ogni esecuzione;
- alla prima esecuzione anche l'arretrato già trovato e mai letto: è quello che
  farebbe "Leggi i nuovi", e il proprietario vuole i volantini letti da soli.

Parte:

- ogni giorno a mezzanotte (Roma), finché l'API è accesa;
- all'avvio dell'API, se l'ultima riuscita è di prima dell'ultima mezzanotte
  (il PC era spento);
- salvando un preset che aggiunge insegne, subito, solo per le insegne nuove;
- a mano, con "Cerca volantini nuovi" nella scheda Volantini (oggi lo stesso
  pulsante cerca soltanto; d'ora in poi mette anche in coda).

Togliendo insegne o regole **non si cancella niente**: le regole tolte non
filtrano più; i volantini in coda, non ancora iniziati, di insegne che nessun
preset usa più escono dalla coda; quello in lettura finisce; quelli già letti
restano finché la pulizia li cancella, come oggi.

Si salvano l'ora dell'ultima esecuzione, quanti volantini nuovi ha trovato e
gli eventuali errori, e la scheda Volantini lo dice ("Ultima ricerca
automatica: oggi alle 00:00, 2 volantini nuovi").

Come gli altri lavori in background: solo da `services/api/src/dev.ts`, spenti
da `VOLANTINI_JOBS=off`; senza località o senza preset non fa niente; tutte le
richieste a dc passano dalla coda unica.

## Dati

- `volantini_presets.products` (JSON): ogni regola ha in più `expression`,
  facoltativa (mancante = uguale al nome). Nessuna migrazione dei dati.
- Tabella nuova degli acquisti (vedi sopra), con migrazione drizzle-kit.
- `volantini_flyers`: una colonna per "annullato a mano" (vedi parte 3).
- `volantini_shopping_items` resta com'è (`purchased` è la spunta "preso" in
  negozio; `query` è il nome della regola).
- Stato della scansione automatica (ora, volantini nuovi, errori): colonne in
  `volantini_settings` o una tabella sua.

## Approcci considerati

**Dove e come confrontare i nomi:**

1. *Ricerca a testo libero di Postgres con lo stemming italiano.* Standard, con
   indice; ma unisce gelato e gel, burro e burrata (misurato). Scartato.
2. *Ricerca a testo libero di Postgres senza stemming*, con `unaccent`, prefissi
   e indice GIN. Corretta e scalabile, ma vuole un'estensione, una funzione
   immutabile per l'indice e un tsquery costruito a mano; serve solo se i dati
   crescono molto, e senza storico dei prezzi non crescono. Rimandato.
3. **Un interprete della sintassi websearch in TypeScript, in `@rc/dc/model`**:
   stesso codice in API e browser, prove senza DB, la regola spiegata in
   chiaro. **Scelto.**
4. *Sintassi Lucene* (campi, intervalli) *o espressioni regolari*: più potenti
   ma più difficili da scrivere, e una regex sbagliata nasconde offerte senza
   avvisare. Scartati per ora; la sintassi scelta si può estendere con campi
   (`negozio:conad`, `prezzo<4`) più avanti.

**Le liste della spesa:** una per volantino (per una spesa da Conad tre liste,
e il rischio di dimenticarne una), una per insegna e data di fine (proposta del
designer), **una per insegna (scelta del proprietario)**.

**I dati da tenere:** anche lo storico dei prezzi di tutti i volantini, oppure
**solo gli acquisti (scelta del proprietario)**; dei prodotti non presi niente.

**Escludere i prodotti che non interessano:** "nascondi questa offerta" (la
settimana dopo torna, scritta diversamente) oppure **le esclusioni nella regola
(scelta del proprietario: "con questo copriamo anche il punto 2")**.

## Decisioni

Del proprietario (20/12):

- Ricerca per prodotti semplici con prezzo massimo; regole componibili,
  sistema "espandibile e scalabile, semplice sia a livello di UI che di
  ricerca, performante".
- Le esclusioni nella regola sostituiscono il "nascondi prodotto".
- Una lista per insegna, con i prodotti di tutti i volantini attivi
  dell'insegna; insegne diverse della stessa catena sono liste diverse.
- Chiusura a mano con la data del giorno; d'obbligo, all'apertura, con la data
  di fine del volantino; quantità e prezzo pagato per ogni acquisto.
- Si salvano solo gli acquisti; niente storico dei prezzi dei volantini, niente
  "presi su totale".
- Confronto di un'offerta con un acquisto passato, in percentuale.
- Scansione ogni giorno a mezzanotte, non configurabile; in background
  all'apertura.
- Avvisi più avanti (email); statistiche più avanti, ma con i dati salvati da
  subito.

Del designer (scelte qui, correggibili):

- Interprete in TypeScript invece della ricerca a testo libero di Postgres.
- Confronto a inizio parola: `gelato` non trova "gelati" (serve `gelat`).
  Prevedibile e visibile nell'anteprima, invece di indovinare i plurali.
- Una pagina sola con le schede; Importa resta a parte; il prototipo si toglie.
- Filtro di scadenza come "valide almeno fino al".
- Voci non prese ancora valide che restano in lista dopo "Ho fatto la spesa".
- Prezzo pagato a pezzo, quantità decimale.
- Scheda Acquisti minima, senza statistiche.
- "Cerca volantini nuovi" che mette anche in coda.
- Insegne tolte: escono dalla coda solo i volantini non iniziati.
- Inter caricato in tutto il sito; livello di risorse in Impostazioni.
- Un prodotto che soddisfa più regole compare sotto ognuna.
- La scheda Volantini mostra le insegne di tutti i preset, con un filtro per
  insegna; la scheda Offerte resta sul preset attivo.
- Acquisti correggibili e cancellabili dalla scheda Acquisti.
- La scansione automatica non rimette in coda i volantini annullati a mano;
  riprova quelli in errore; alla prima esecuzione prende anche l'arretrato.

## Vincoli (come in Volantini)

- Solo in locale, utente unico; i giorni sono quelli di Roma.
- Nessun test tocca dc, Photon o Ollama: dipendenze finte (`deps.ts`). I test
  col DB usano `risparmiocasa_test` (`describeWithTestDb`).
- Solo sintassi TypeScript cancellabile in `services/api` e nei pacchetti che
  importa (anche `@rc/dc/model`).
- UI con i componenti `@rc/ui` dai wrapper; le scritture dalla pagina passano
  dall'API con il controllo `sec-fetch-site`.
- Aprire Volantini non scrive niente finché lo stato non è caricato (la
  chiusura d'obbligo scrive solo quando l'utente conferma).
- e2e con l'API finta nel browser per i percorsi nuovi: regola con esclusione,
  aggiunta alla lista, "Ho fatto la spesa", chiusura d'obbligo.
- `bun run check` verde prima di ogni consegna.

## Fuori

- Avvisi (email) e statistiche.
- Storico dei prezzi dei volantini.
- Correggere i prezzi letti male dal modello (raccolta punti).
- Ricerca approssimata per i nomi letti male, campi nella sintassi,
  espressioni regolari.
- Riconoscere lo stesso prodotto fra catene diverse oltre la regola di
  somiglianza.
- Tenere sveglio il PC per la scansione di mezzanotte.
- Cambiare Importa.

## Ordine di lavoro

Tre parti, ognuna con il suo piano e utile da sola:

1. **Regole di ricerca e pagina Offerte** (con Volantini, editor del preset e
   lista come oggi).
2. **Liste per insegna e acquisti** (chiusure, scheda Acquisti, confronto nelle
   offerte). Presto, perché gli acquisti servono a tutto il resto e prima si
   salvano meglio è.
3. **Scansione automatica.**

## Lasciato all'implementatore

- Nomi e forma di route API, tabelle, colonne e chiavi i18n.
- Il disegno preciso dell'editor della regola, dei filtri e delle finestre di
  chiusura, partendo dal prototipo.
- Come l'anteprima "trova N offerte" ottiene il numero (chiamata di ricerca o
  route sua).
- Come programmare la mezzanotte (un timer verso la prossima, ricalcolato).
