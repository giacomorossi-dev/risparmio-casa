# Volantini: solo i volantini della spesa — design

Data: 2026-12-19, aggiornata il 2026-12-20 · Stato: approvato, implementato

## Obiettivo

Leggere un volantino con Qwen costa circa 9 s per guardare l'immagine di ogni
pagina, più 5–40 s per scrivere i prodotti (circa 28 token/s): da 15 a 50 s a
pagina. Quando il PC è sveglio, la coda va già alla velocità prevista. La
velocità del modello in sé è al limite su questo PC: GPU alla frequenza
massima, tutto il modello sulla GPU, flash attention già attiva.

Ma una buona parte del tempo va in pagine che non servono. Nella coda del
18/12, circa 8 volantini su 22 erano cataloghi che non sono spesa: Catalogo
Giocattolo, Idee Regalo, Addobbo Natale, Cashback, Carta Conad. Un catalogo
giocattoli di 40 pagine costa circa 15 minuti di modello.

Il proprietario vuole **saltare quello che non è spesa** ("saltiamo tutto
quello che non è cibo"), con una spunta in una sezione di impostazioni
generale.

- Detersivi, igiene personale, carta e prodotti per animali **sono spesa** e
  si leggono ("leggili").
- Il riconoscimento lo fa il modello guardando la pagina, non il titolo del
  volantino ("vorrei guardare all'inizio di ogni pagina… se cambia contesto
  allora saltiamo il volantino").

Perché: la coda deve spendere il tempo del modello solo su ciò che serve per
la spesa, e finire prima.

## Misure che hanno deciso il design (19/12)

Benchmark sulle stesse 23 pagine di ottobre (3 volantini, con i prodotti veri
dai dati JSON-LD). Risultati in `~/.cache/dvc-extraction-test/results2/`
(`ol-*` via Ollama, `ls-*` via `llama-server` diretto con gli stessi
parametri di Ollama), punteggio con `bun eval2.ts`.

| Configurazione | s/pagina | Prodotti trovati | Prezzo giusto |
|---|---|---|---|
| **Ollama come oggi**: 1024 px, una pagina alla volta | 19,3 | 99% | 99% |
| Ollama con `OLLAMA_NUM_PARALLEL=2`, due pagine insieme | 21,1 | 99% | 99% |
| `llama-server` diretto, una pagina alla volta | 18,9 | 99% | 99% |
| `llama-server` diretto, due pagine insieme (`-np 2`) | 15,1 | 99% | 99% |
| `llama-server` diretto, 896 px (circa 750 token) | 11,6 (mediana) | 96% | 96% |
| `llama-server` diretto, 768 px (circa 550 token) | 12,0 | 87% | 92% |

Cosa dicono:

- **Due pagine insieme non funzionano con Ollama.** Ollama 0.40.4 avvia il
  suo `llama-server` con `-np 1` anche con `NUM_PARALLEL=2`, quindi le
  richieste vanno in fila. Il −20% esiste solo usando `llama-server`
  direttamente, ed è un progetto a parte (vedi "Fuori").
- **Meno token per l'immagine** fanno perdere troppi prodotti e prezzi.

Altre misure, sui volantini veri:

- Su 175 pagine lette: lettura dell'immagine 8,6 s di mediana (circa 1200
  token, sempre); scrittura 5,3 s di mediana, fino a 40 s. Il 17% delle
  pagine non ha prodotti ("NESSUNO") e costa comunque i 9 s della lettura.
- Riconoscere le pagine già lette in altri volantini (checksum, confronto a
  quadretti) **non conviene**. Fra Conad e Conad Superstore le pagine
  differiscono per il logo, e i volantini con lo stesso titolo di altre
  insegne sono pubblicazioni diverse. Il checksum riconosce circa 4 pagine su
  70. Idea abbandonata.

## Comportamento

### La spunta

- Nuova pagina **Impostazioni** del sito (`/impostazioni`), raggiungibile da
  un'icona a ingranaggio nell'intestazione, accanto al cambio tema. È la
  prima pagina di impostazioni generale. Per ora ha una sola sezione,
  **Volantini**, con la voce **"Leggi solo i volantini della spesa"** e una
  riga di spiegazione: cibo, bevande, casa e igiene, animali; le altre pagine
  si saltano, e se le prime pagine non sono spesa si salta il resto del
  volantino.
- **Accesa di partenza.**
- Si salva nel DB, come il livello delle risorse. Vale per tutta la coda,
  anche per i volantini già in coda.
- Spenta: la lettura è quella di oggi, a parte la parola sul contesto (vedi
  sotto), che si ignora.
- La coda la rilegge prima di ogni pagina, come il livello: un cambio vale
  dalla pagina successiva.

### La parola sul contesto

Il modello, nella **stessa risposta** con cui elenca i prodotti, scrive per
prima riga il contesto della pagina, guardando titoli e prodotti:

- **spesa**: la pagina ha prodotti da spesa di supermercato, anche se insieme
  ad altro: cibo e bevande, detersivi e prodotti per la casa, igiene e cura
  della persona, carta, prodotti per neonati, cibo e prodotti per animali.
  Una pagina mista è spesa.
- **non spesa**: solo altri prodotti (giocattoli, regali, addobbi, pentole e
  oggetti per la casa, tessile, elettronica, abbigliamento…).
- **nessun prodotto**: copertina, pagina informativa, regolamento. Oggi
  corrisponde alla risposta "NESSUNO".

Le parole esatte e la posizione nella richiesta le sceglie l'implementatore,
con il benchmark (vedi "Controllo della qualità").

La risposta di Ollama si legge **mentre arriva** (`stream: true`, oggi è
`false`).

- Spunta accesa e prima riga "non spesa": la richiesta si interrompe subito.
  Si risparmia la scrittura, che è la parte costosa delle pagine piene. Della
  pagina non si salva nessun prodotto.
- Spunta spenta, o prima riga diversa: si legge fino in fondo come oggi.
- **Nel dubbio si legge.** Se la prima riga manca o non si capisce, la pagina
  conta come spesa e si legge tutta. Un salto sbagliato fa perdere offerte;
  una pagina letta in più costa solo tempo.

### Quando si salta il volantino

- **Dopo 2 pagine non spesa di fila, prima di qualunque pagina di spesa**
  (decisione del proprietario) il resto del volantino non si legge. Dopo una
  pagina di spesa il volantino non si salta più: le sue pagine non spesa si
  saltano una per una (decisione del 20/12, dopo le prove: vedi l'Esito).
- Alla ripresa dopo un riavvio, se il volantino ha già prodotti salvati vale
  come se avesse già avuto una pagina di spesa.
- Le pagine "nessun prodotto" non contano: non interrompono la serie e non la
  allungano.
- Una pagina non spesa isolata, fra pagine di spesa, si salta senza salvarne
  i prodotti, e si prosegue.
- `pages_read` avanza anche sulle pagine saltate. Dopo un'interruzione si
  riparte dalla pagina giusta.

### Il volantino saltato

- **Resta "scaricato"**, quindi entra nella ricerca con i prodotti delle
  pagine di spesa lette prima del salto. La ricerca oggi usa solo i volantini
  con stato `downloaded`, e così non va toccata.
- Si ricorda **da quale pagina** è stato saltato.
- Nel pannello "Volantini vicini" la riga mostra **"saltato: non è spesa
  (da pag. N)"** al posto di "scaricato", e ha un pulsante **"Leggi comunque"**.
- **"Leggi comunque"** rimette il volantino in coda e lo rilegge **dalla
  pagina 1, senza il controllo**, per quel solo volantino. Così prende anche
  le pagine non spesa saltate prima. Costa la rilettura delle poche pagine di
  spesa già lette, ma è un'azione rara. In dettaglio:
  - da "saltato" (`downloaded` con `skipped_from_page`) passa a `queued`, con
    `read_all = true` e `pages_read = 0`. È un passaggio nuovo: oggi
    `enqueue` prende solo `idle` ed `error`;
  - durante la rilettura il volantino non è `downloaded`, quindi i suoi
    prodotti spariscono dalla ricerca per quei minuti. I prodotti restano nel
    DB e ogni pagina riletta sostituisce la sua;
  - a lettura finita (`finish`) è un volantino scaricato normale:
    `skipped_from_page` torna null e `read_all` false;
  - **Annulla durante la rilettura lo riporta a "saltato"**: `downloaded`,
    `skipped_from_page` com'era, `read_all = false`, prodotti salvati fin lì.
    Non lo manda a "da scaricare", dove sparirebbe dalla ricerca e un nuovo
    Scarica lo rifarebbe saltare;
  - dopo un errore `read_all` resta, così Riprova continua senza controllo;
  - sui volantini scaduti il pulsante non c'è, come per Scarica.
- Un volantino senza nessuna pagina di spesa (un catalogo giocattoli) finisce
  scaricato e saltato, con 0 prodotti: nella ricerca non compare nulla.
- I volantini già letti prima di questa modifica (per esempio il Catalogo
  Giocattolo di Superstore) restano come sono.

## Controllo della qualità (prima di cambiare la richiesta al modello)

La richiesta con la parola sul contesto passa tre prove, con gli strumenti di
`~/.cache/dvc-extraction-test`. `bench2.ts` legge le 23 pagine via Ollama ed
`eval2.ts` dà i punteggi.

`bench2.ts` punta ancora alla porta 11434: va usata quella di Ollama nel
progetto (4102, o `OLLAMA_URL`). La pagina di riscaldamento non deve essere
una delle 23, altrimenti la cache di Ollama falsa il tempo di quella pagina.

1. **Prodotti**: sulle 23 pagine, prodotti trovati e prezzo giusto **non
   scendono di più di 1 punto** rispetto alla richiesta di oggi, misurata via
   Ollama nella stessa sessione (oggi 99% e 99% sui dati JSON-LD; 1 punto
   sono 1–2 prodotti su circa 155, il rumore di una riga in più).
2. **Nessuna pagina di spesa saltata** (0 errori ammessi):
   - nessuna delle 23 pagine risulta "non spesa";
   - lo stesso su tutte le pagine di 2 volantini di spesa già letti (per
     esempio "Buone Feste" di Conad, 25 pagine, e "SAPORI IN FESTA NATALE" di
     Eurospin). Ogni pagina che fra i prodotti già salvati nel DB ne ha almeno
     uno della spesa (cibo, casa e igiene, animali) deve risultare "spesa".
   - Le pagine con soli prodotti non spesa non contano per la prova: si
     elencano nel resoconto.
   - Fra le pagine della prova ce ne dev'essere almeno una di soli detersivi
     o igiene, e deve risultare "spesa".
3. **Cataloghi riconosciuti**: su 2 cataloghi non spesa (il Catalogo
   Giocattolo di Superstore, già letto, e un catalogo addobbi o idee regalo
   di Ipercoop, da dc), con la regola delle 2 pagine di fila il volantino si
   salta **entro la quarta pagina**.

Se la parola in testa peggiora i prodotti, si prova a riformularla: in fondo
alla risposta non serve, perché va letta prima. Se nessuna forma regge, se ne
riparla con il proprietario prima di andare avanti.

### Esito (20/12)

Provate quattro forme della richiesta. Risultati in
`~/.cache/dvc-extraction-test/results2/ctx-*`, `probe-results/` e
`gate-results/`; script `bench-context.mjs`, `probe-eval.py` e `gate-eval.py`.

- **1, riga sul contesto in testa, con elenchi lunghi.** Prezzi giusti scesi
  dal 99% al 96%: il modello sceglieva più spesso il prezzo "anziché". Scartata.
- **2 e 4, riga sul contesto in fondo.** I prezzi tengono, ma quasi tutto
  risulta SPESA: la 4 riconosce come non spesa 1 pagina su 14, e i cataloghi
  non verrebbero mai saltati. Scartate. Conta il posto della riga più delle
  parole.
- **3, riga corta in testa, spesa e altro definiti per categorie concrete.
  Scelta.**
  - **Prova 1**: prodotti trovati 156 su 158, prezzi giusti 154 su 156, uguali
    alla richiesta di prima. La lettura della richiesta costa circa 0,7 s in
    più a pagina.
  - **Prova 2**: 0 pagine di spesa scartate su Conad "Buone Feste" (25 pagine)
    ed Eurospin "SAPORI IN FESTA NATALE" (26). La pagina di soli detersivi e
    carta e quella di sola igiene risultano SPESA. Delle 8 pagine Eurospin con
    soli prodotti non spesa, 6 risultano ALTRO; macchina del caffè, microonde e
    friggitrice risultano SPESA, un errore che costa solo tempo.
  - **Prova 3**: Catalogo Giocattolo Superstore e Catalogo Addobbo Natale
    Ipercoop saltati alla pagina 2.
- **Per le pagine vuote** il modello scrive la parola sul contesto e poi
  NESSUNO. Il codice le conta come pagine senza prodotti (trovato dalla
  revisione).
- **Conseguenza della regola delle 2 pagine.** Contando solo le pagine di
  fila, l'Eurospin verrebbe saltato da pag. 22 (giocattoli, poi
  elettrodomestici e viaggi), e si perderebbe la pag. 26, di nuovo spesa
  (patate, burro, prosciutto: 9 prodotti). **Decisione del proprietario**: si
  salta solo prima di qualunque pagina di spesa. Così né l'Eurospin né il
  Conad si saltano, e i cataloghi, che sono ALTRO dalla pagina 1, sì.

## Dati

- `volantini_download_settings` (una riga, come il livello): nuova colonna
  `only_groceries boolean not null default true`.
- `volantini_flyers`: due colonne nuove:
  - `skipped_from_page integer` (null = non saltato): la prima delle due
    pagine non spesa di fila, prima di ogni pagina di spesa;
  - `read_all boolean not null default false`: "Leggi comunque", cioè per
    questo volantino niente controllo.
- La migrazione è generata da drizzle-kit, come le altre.
- `SavedFlyer` (in `@rc/dc/model`) espone `skippedFromPage`. La pagina
  Impostazioni legge e salva `onlyGroceries` con una route sua; il pannello
  non ne ha bisogno.

## Approcci considerati

**Come riconoscere ciò che non è spesa:**

1. *Parole nel titolo del volantino* (giocattol, regal, addobb, cashback…).
   Non costa nulla, ma un titolo nuovo o vago passa, e i titoli ambigui sono
   molti ("Ceste e strenne", "Speciale inverno e regali", "IN OMAGGIO"). Il
   proprietario vuole che si guardino le pagine. Scartato.
2. *Una domanda separata al modello per pagina* ("spesa sì/no"). Costa altri
   9 s su ogni pagina di spesa (+50% proprio sulle pagine utili). Scartato.
3. **La prima riga della stessa risposta, letta mentre arriva.** Sulle pagine
   di spesa costa un paio di token; sulle pagine non spesa si risparmia la
   scrittura. **Scelto.**

**Quando saltare il volantino:** alla prima pagina non spesa (perde la spesa
dopo una sezione "bazar" in mezzo), **dopo 2 di fila (scelto dal
proprietario), ma solo prima di qualunque pagina di spesa (deciso dopo le
prove)**, oppure mai, saltando solo le singole pagine (ogni pagina costa
comunque 9 s).

**Altre strade per la velocità, misurate e scartate o rimandate:**

- *Due pagine insieme.* Con Ollama non c'è guadagno (vedi "Misure"). Con
  `llama-server` diretto si guadagna il 20%, ma bisogna sostituire Ollama nel
  progetto. Rimandato a un progetto a parte, scelta del proprietario.
- *Meno token per l'immagine.* Anche qui servirebbe `llama-server` diretto.
  A 896 px si guadagna circa un quarto del tempo, ma si scende al 96% sia di
  prodotti trovati sia di prezzi giusti. In un'app di confronto prezzi non
  vale.
- *Pagine già lette in altri volantini* (vedi "Misure").
- *Modelli più piccoli* (misurati a ottobre): qwen3.5:2b è 1,8 volte più
  veloce, ma dà il prezzo giusto solo all'87%.

## Decisioni

Del proprietario (19–20/12):

- Saltare ciò che non è spesa, con una spunta in una sezione di impostazioni
  generale.
- Riconoscimento guardando le pagine, non il titolo.
- Volantino saltato dopo 2 pagine non spesa di fila, solo prima di qualunque
  pagina di spesa ("salta solo prima di trovare pagine di spesa").
- Detersivi, igiene, carta e animali sono spesa: si leggono ("leggili").
- Meno token per l'immagine: no. Due pagine insieme: non con Ollama; il
  passaggio a `llama-server` diretto resta fuori da questo lavoro.
- Riepilogo approvato ("ok"): pagina Impostazioni con l'ingranaggio, spunta
  accesa di partenza, volantino saltato con "Leggi comunque", prodotti già
  letti che restano.

Del designer (scelte qui, correggibili):

- Il volantino saltato resta `downloaded`, con `skipped_from_page`, invece di
  avere uno stato nuovo: la ricerca non cambia.
- "Leggi comunque" rilegge dalla pagina 1. Toglie per qualche minuto i
  prodotti del volantino dalla ricerca, e Annulla lo riporta a "saltato".
- Nel dubbio sulla prima riga, la pagina è spesa.
- Le parole della UI dicono "spesa" ("Leggi solo i volantini della spesa",
  "saltato: non è spesa (da pag. N)") e non "alimentare", che con detersivi e
  igiene non è più esatto.
- Soglie del controllo di qualità: 1 punto di tolleranza sui prodotti, zero
  pagine di spesa saltate, cataloghi saltati entro la quarta pagina.
- La serie delle pagine non spesa non sopravvive a un riavvio: si ricomincia
  a contare, e al massimo si legge una pagina in più.
- `/impostazioni` usa il tema del sito (`theme-site`).

## Vincoli (come in Volantini)

- Nessun test tocca dc, Photon o Ollama: dipendenze finte (`deps.ts`), e
  `readPage` si prova con un `fetch` finto che manda la risposta a pezzi.
- Solo sintassi TypeScript cancellabile in `services/api` e nei pacchetti che
  importa.
- UI: componenti `@rc/ui` dai wrapper. La spunta è il `Checkbox` già usato
  nel pannello. Le stringhe della shell (intestazione, pagina Impostazioni)
  passano da `@rc/i18n`.
- Le scritture dalla pagina passano dall'API, con il controllo
  `sec-fetch-site` di oggi.
- e2e con l'API finta nel browser: la pagina Impostazioni (la spunta si
  salva) e la riga "saltato" con "Leggi comunque".

## Fuori

- Due pagine insieme e qualunque passaggio a `llama-server` diretto al posto
  di Ollama: progetto a parte, se la coda resta troppo lenta.
- Filtrare i singoli prodotti non spesa dentro le pagine di spesa.
- Cambiare la ricerca.
- Riclassificare i volantini già letti.
- Ridurre i token dell'immagine, riconoscere le pagine già lette.
- Tenere sveglio il PC durante la coda.
- Altre impostazioni nella pagina nuova: per ora solo questa voce. Il livello
  delle risorse resta nel pannello.

## Lasciato all'implementatore

- Le parole esatte della richiesta al modello e il formato della prima riga,
  scelti col benchmark.
- Come leggere il flusso di Ollama (NDJSON) e interromperlo.
- Nomi e forma delle route API (leggere e salvare `only_groceries`, "Leggi
  comunque") e delle chiavi i18n dell'intestazione e della pagina
  Impostazioni.
