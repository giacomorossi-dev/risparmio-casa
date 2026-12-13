# Volantini con Qwen — design

Data: 2026-12-12, aggiornata il 2026-12-13 · Stato: approvato

## Obiettivo

Volantini oggi prende i prodotti di un volantino dai dati strutturati (JSON-LD)
della sua pagina su doveconviene.it ("dc"), mentre la ricerca è in corso. Quei
dati si fermano a **100 prodotti** per volantino (verificato di nuovo il
12/12: il volantino Lidl `flyerId=1771000` ha esattamente 100 blocchi
`Product` e 70 pagine). Sui volantini grandi la ricerca perde prodotti senza
dirlo.

Dopo, i prodotti si **leggono dalle immagini delle pagine** con un modello
locale (Qwen3-VL 4B via Ollama), **una volta per volantino**, quando il
proprietario lo scarica. La ricerca diventa locale: niente dc e niente AI,
istantanea, su tutti i prodotti dei volantini scaricati.

Perché: il proprietario vuole i dati **completi** e da **una sola fonte**
("userei solo il modello per evitare dati diversi"). Non gli interessa vedere
risultati subito.

## Flusso, dall'inizio alla fine

1. **Località e preset**: come oggi.
2. **Scansiona** (pulsante, mai in automatico). Per la località e le insegne
   del preset attivo, si leggono su dc le pagine "nelle vicinanze" delle
   categorie di quelle insegne. Sono le stesse richieste che oggi fa la prima
   fase della ricerca (`matchingFlyers` in `packages/dc/src/server/scrape.ts`),
   e si confrontano le insegne allo stesso modo, per slug o per nome esatto.
   Ogni volantino trovato:
   - si salva per `flyerId` con i dati della sua scheda: insegna, nome proprio,
     copertina, categoria, indirizzo e la scritta di validità di dc ("Scade
     mercoledì");
   - si collega alla località, con la distanza della scheda.

   Una scansione **sostituisce**, per quella località e quelle insegne, i
   volantini trovati dalla scansione precedente. Toglie solo i collegamenti:
   un volantino che la scansione non trova più resta salvato, con i suoi
   prodotti, perché può valere per altre località, e se è in coda o in lettura
   continua. Semplicemente non compare più nell'elenco né nella ricerca di
   quella località. Lo cancella la pulizia, con le sue regole.

   Il `flyerId` si prende dall'indirizzo della scheda (`flyerId=1771000`).
   L'indirizzo si salva senza il parametro `sp`, che cambia da una scansione
   all'altra e oggi crea doppioni (`sp=5` e `sp=6`). Così il raggruppamento
   della lista della spesa per indirizzo resta stabile.
3. **Elenco dei volantini trovati**, con lo stato di ognuno:
   `da scaricare → in coda → in scaricamento (pagine lette / totale) →
   scaricato`, più `errore` e `scaduto`. Un volantino già scaricato, anche per
   un'altra località, compare subito come scaricato.

   `scaduto` non si salva: si calcola. Un volantino è scaduto quando è passato
   il giorno della sua scadenza, ora italiana; il giorno della scadenza vale
   ancora. Un volantino scaduto non si può mettere in coda. Se il blocco
   `Article` non ha la scadenza, il volantino non risulta mai scaduto e lo
   cancella la regola dell'ultima scansione.
4. **Scarica** uno, oppure **Scarica tutti** (quelli da scaricare dell'elenco).
   - Si legge **un volantino alla volta**, in ordine di richiesta. La coda va
     avanti da sola finché l'API è accesa e riprende dopo un riavvio.
   - Un volantino in coda o in lettura si può **annullare**: torna subito "da
     scaricare" e tiene le pagine già lette. Se è in lettura, la richiesta in
     corso a Ollama si interrompe e quella pagina si scarta.
   - Un volantino in errore ha **Riprova**, che riparte dalla prima pagina non
     letta. Vale lo stesso per **Scarica** su un volantino annullato a metà.
   - **Stato della coda**, unico per tutta la coda e restituito insieme agli
     stati dei volantini:
     - `attiva`;
     - `in pausa`, per la memoria: il volantino resta "in scaricamento";
     - `ferma`, perché Ollama non risponde: i volantini restano "in coda", e la
       pagina mostra il motivo e un pulsante **Riprendi**. Anche un nuovo
       Scarica o un Riprova fanno ripartire la coda.
   - All'avvio dell'API, un volantino rimasto "in scaricamento", perché l'API è
     stata chiusa a metà, torna "in coda" e la coda riparte dalla sua prima
     pagina non letta.
   - **Risorse**: Basso, Medio o Alto (vedi "Risorse" più sotto), scelto nel
     pannello. Vale dalla pagina successiva e resta salvato.
5. **Cerca**: si cerca nei volantini scaricati della località, per le insegne
   del preset, coi prodotti del preset.
   - È una richiesta normale con risposta immediata, senza flusso NDJSON né
     annullamento.
   - Cosa entra nella ricerca: i volantini collegati alla località dall'ultima
     scansione, delle insegne del preset, nello stato "scaricato". Un volantino
     annullato a metà non entra, anche se ha delle pagine lette.
   - I volantini scaduti ma non ancora cancellati entrano, segnati "Scaduto"
     come oggi. Il filtro "Nascondi scaduti" dei risultati c'è già.
   - Se tra i volantini trovati alcuni non sono scaricati, i risultati lo dicono
     ("2 volantini non ancora scaricati"). Si contano i volantini collegati,
     delle insegne del preset, né scaricati né scaduti.
   - La spunta "nei risultati" resta com'è oggi: filtra la risposta nella
     pagina, vale per la ricerca corrente e non si salva. La richiesta non la
     conosce.
   - Quando un volantino finisce di scaricarsi mentre sono aperti dei risultati,
     la ricerca si ripete da sola.
6. **Risultati e lista della spesa**: come oggi (riepilogo, gruppi per prodotto,
   carrello). In più, ogni prodotto ha "pag. N", che apre il volantino su dc a
   quella pagina. Il numero di pagina si salva anche nella lista della spesa.
7. **Pulizia**: un volantino si cancella **7 giorni dopo la scadenza**, con i
   suoi prodotti e i collegamenti alle località. Un volantino mai scaricato non
   ha la data di scadenza: si cancella 7 giorni dopo l'ultima scansione che lo
   ha trovato.

La pagina Risultati, a grandi linee (il pannello dei volantini prende il posto
della riga di copertine `FlyerStrip`):

```
Sei qui: Rimini - 47921
[Preset: Spesa settimanale ▾]  Modifica
Volantini vicini · 5 trovati, 2 scaricati · scansione di oggi 10:32
                      Risorse [Medio ▾]      [Scansiona] [Scarica tutti]
 Lidl ✓ scaricato [✓ nei risultati]   Coop ▓▓▓░░ 12/40 [Annulla]
 Conad · in coda [Annulla]   Eurospin [Scarica]   MD ⚠ errore [Riprova]
[Cerca]  → cerca nei 2 volantini scaricati
Riepilogo · risultati per prodotto (come oggi) · "pag. 12" su ogni prodotto
```

La spunta "nei risultati" è quella di oggi: un volantino scaricato si esclude
dai risultati della ricerca corrente.

## Lettura di un volantino

Tutto quello che segue è stato verificato a ottobre (prova su 23 pagine) o il
12/12 sul volantino Lidl citato sopra.

1. **Pagina del volantino su dc** (dalla coda di dc, come oggi). Dall'HTML si
   prendono due cose:
   - il codice della pubblicazione, `"publicationId":"it_it_998283"`;
   - la **scadenza**, dal blocco JSON-LD `Article`: `"expires": "2026-12-16"`.

   I prodotti del JSON-LD **non** si usano.
2. **Elenco delle pagine** dal visualizzatore di dc:
   `GET https://api-viewer-zmags.shopfully.cloud/publication_pages/<cc>/<id>/1`
   (per `it_it_998283`: `cc = it_it`, `id = 998283`).
   - Risponde con `publicationDescriptor.numberOfPages` e `pageDescriptors[]`,
     ognuno con `bundlePath`.
   - Le pagine arrivano a gruppi: `GET https://<bundlePath>?format=all` dà fino
     a 10 pagine, ciascuna con `pageNumber` e `pageRepresentationDescriptors`.
     Si scarica ogni `bundlePath` **distinto** una volta sola: 7 richieste per
     70 pagine.
   - Il totale delle pagine è il numero di `pageNumber` distinti che i gruppi
     restituiscono. Se differisce da `numberOfPages` vale quello restituito.
     Nessuna pagina restituita: `errore`.
   - Ogni pagina esiste in più dimensioni, in JPEG e WebP (per esempio da
     128×217 a 1200×2036). Si usa un JPEG abbastanza grande da arrivare a 1024
     px sul lato lungo, se c'è.
3. **Per ogni pagina**, in ordine di `pageNumber`, dalla prima non ancora letta:
   1. si scarica l'immagine (`https://<resourcePath>`);
   2. si riduce in modo che stia in **1024×1024** (mai ingrandita), in JPEG di
      qualità 70. Più piccola non conviene (misura del 13/12 sulle stesse 23
      pagine di ottobre): sotto 1024 px Ollama riporta l'immagine allo stesso
      numero di token prima di leggerla, quindi il tempo non cambia (768 px:
      465 s in tutto contro 467) e si perde dettaglio (768 px: 98% dei prodotti
      contro 99%; 512 px: 89%);
   3. si manda a Ollama: `POST /api/chat` con modello `qwen3-vl:4b-instruct`,
      `stream: false`, `keep_alive: "10m"`, opzioni `temperature: 0`,
      `num_ctx: 4096`, `num_predict: 1200`, e un solo messaggio utente con
      l'immagine e questo testo, alla lettera:

      ```
      Questa è una pagina di un volantino di un supermercato italiano.
      Elenca TUTTI i prodotti in offerta, uno per riga, in questo formato:
      nome del prodotto con marca e formato | prezzo finale
      Il prezzo finale è quello da pagare, il più grande ed evidenziato: non il prezzo barrato o "anziché".
      Esempio:
      AIA Polpettine di Suino 320 g | 3,99
      Scrivi solo le righe dei prodotti, senza altro testo. Se la pagina non ha prodotti scrivi NESSUNO.
      ```
   4. si legge la risposta riga per riga, come nella prova di ottobre
      (`parseLines` in `~/.cache/dvc-extraction-test/bench2.ts`):
      - una riga senza `|` si ignora, quindi anche `NESSUNO`;
      - al nome si tolgono elenchi puntati o numerati in testa;
      - il prezzo è il primo `\d+ [,.] \d{1,2}`, altrimenti il primo numero
        intero, altrimenti nessun prezzo;
      - una riga senza nome si ignora;
   5. **in una transazione** si salvano i prodotti della pagina (nome, prezzo,
      numero di pagina, ordine nella pagina) e si aggiorna il conteggio delle
      pagine lette. Così un'interruzione non perde nulla e non crea doppioni.
4. Lette tutte le pagine, il volantino è **scaricato**. Una pagina senza
   prodotti è normale: copertina, ricette, pagine di servizio.

**Il link alla pagina** di un prodotto è l'indirizzo salvato del volantino
(che contiene già `flyerId=<id>`) con `flyerPage=<N>`. N parte da 1 e segue lo stesso ordine di
`pageNumber` (verificato a ottobre: la pagina 5 apriva "4/5 di 8").

**Tempi**: circa 18–20 secondi a pagina di mediana su questo portatile (iGPU
Intel Lunar Lake con Vulkan); le pagine fitte arrivano a 60–80 secondi. Un
volantino da 70 pagine richiede 25–40 minuti.

**Errori**
- Ollama non raggiungibile, oppure il modello che si chiude per mancanza di
  memoria (Ollama risponde con un errore o senza i tempi di esecuzione): il
  volantino va in `errore` con un messaggio chiaro, per esempio "Ollama non è
  avviato: lancia `bun run dev`". **La coda si ferma**: gli altri volantini
  fallirebbero allo stesso modo.
- Errori del singolo volantino (pagina di dc sparita, visualizzatore che non
  risponde dopo i tentativi): quel volantino va in `errore` e la coda passa al
  successivo.
- Le richieste al visualizzatore e alle immagini usano gli stessi tentativi con
  attesa di `fetchWithRetry`.

**Memoria**: prima di ogni pagina, se la memoria disponibile è sotto la soglia
del livello (**8 GB**, o 12 a livello Basso), la coda si mette **in pausa** e
lo dice ("In pausa: servono 8 GB di memoria libera, ora 5"). Riprende da sola
quando la memoria torna. Motivo: a ottobre, con Chrome aperto, il modello è
stato chiuso due volte per mancanza di memoria, e la memoria della iGPU non si
può limitare a un processo.

## Risorse: basso, medio, alto

La memoria che usa il modello non si può limitare: ogni volta che legge una
pagina occupa 6–8 GB, a qualunque livello. Il livello regola quanto la lettura
lavora di fila e quanto spazio lascia al resto del computer.

| Livello | Pausa dopo ogni pagina | Memoria libera richiesta prima di una pagina | Modello liberato a coda vuota | 70 pagine |
|---|---|---|---|---|
| Basso | quanto è durata la pagina | 12 GB | subito | ~50–80 min |
| **Medio** (predefinito) | metà della durata | 8 GB | dopo 10 minuti | ~40–60 min |
| Alto | nessuna | 8 GB | dopo 10 minuti | ~25–40 min |

- La pausa viene dopo una pagina e prima della successiva, anche se è di un
  altro volantino; a coda vuota non c'è pausa. Annulla la interrompe.
- "Liberato subito" vuol dire che, quando la coda si svuota, si chiede a Ollama
  di togliere il modello dalla memoria (`keep_alive: 0`).
- A tutti i livelli Ollama gira con priorità bassa per il processore (`nice`):
  cede il passo alle altre app solo quando servono.

## Dati

Le tabelle `volantini_flyers` e `volantini_flyer_products` di oggi
contengono solo una cache, letta dal JSON-LD: si **sostituiscono**. I 4
volantini salvati oggi si perdono, ed è voluto. Preset, impostazioni, lista
della spesa ed elenco insegne non si toccano.

- **Volantino**, uno per `flyerId` di dc:
  - indirizzo su dc, insegna (slug e nome), nome proprio, copertina, categoria;
  - scritta di validità della scheda;
  - scadenza come data, che arriva con lo scaricamento;
  - codice della pubblicazione;
  - stato e messaggio d'errore;
  - pagine totali e pagine lette;
  - quando è entrato in coda, quando è stato scaricato, quando l'ha visto
    l'ultima scansione.
- **Prodotto**: volantino, numero di pagina, ordine nella pagina, nome, prezzo
  finale (può mancare). Si cancella col volantino.
- **Località → volantini**: chiave della località, volantino, distanza, quando
  è stato visto. La chiave sono latitudine e longitudine a 3 decimali (circa
  100 m), come la cache di `nearby.ts`. Si cancella col volantino.
- **Lista della spesa**: un prodotto aggiunto tiene in più il numero di pagina,
  facoltativo (i prodotti già in lista non lo hanno).
- **Impostazioni della coda**: il livello delle risorse, una riga sola.

## Ollama

- Il programma e il modello stanno **nel progetto**, in `.ollama/` (fuori da
  git), non più in `~/.cache/dvc-extraction-test`, che è una cartella di
  cache. Su questo computer si **copiano** da lì: Ollama 0.40.4 e
  `qwen3-vl:4b-instruct` (3,3 GB), senza riscaricarli. Altrove si scaricano.
  La preparazione è un passo di `dev:bootstrap`.
- `bun run dev` avvia Ollama insieme a sito e API, in un processo isolato
  (`systemd-run --user --scope`), così se finisce la memoria viene chiuso solo
  lui e non il terminale, con priorità bassa (`nice -n 10`). Variabili come a
  ottobre:
  - `OLLAMA_VULKAN=1`, `OLLAMA_IGPU_ENABLE=1`;
  - `OLLAMA_HOST=127.0.0.1:11434`;
  - `OLLAMA_KEEP_ALIVE=10m`: il modello libera la memoria dopo 10 minuti di
    inattività;
  - `OLLAMA_MAX_LOADED_MODELS=1`;
  - `OLLAMA_MODELS=<progetto>/.ollama/models`.
- L'API trova Ollama su `OLLAMA_URL`, con predefinito `http://127.0.0.1:11434`.

## Approcci considerati

1. **Lettura dentro l'API, coda e stato nel DB (scelto).** La coda gira nel
   processo dell'API, un volantino alla volta, e lo stato sta nel DB, quindi
   sopravvive ai riavvii. È lo stesso schema della costruzione dell'elenco
   insegne. Un solo server da avviare. La memoria è già protetta: Ollama gira
   in un processo isolato e l'API fa solo richieste HTTP.
2. **Processo di lettura separato.** Isola la coda dall'API, ma vuol dire un
   pezzo in più da avviare e coordinare, e per un utente solo non dà nulla.
   Scartato.
3. **Comando da terminale senza pagina** (`bun run volantini:scarica`).
   Perde l'elenco con gli stati e l'avanzamento che il proprietario ha chiesto.
   Scartato.
4. **JSON-LD subito e modello dopo, a completare.** Proposto
   dall'implementatore, rifiutato dal proprietario: due fonti danno dati
   diversi.

## Decisioni

Del proprietario:

- Solo il modello, niente prodotti dal JSON-LD, nemmeno come primo risultato
  rapido (12/12).
- Flusso del 15/10:
  - scansione e scaricamento a mano, con "Scarica tutti", un volantino alla
    volta;
  - gli stati elencati sopra; per il proprietario un volantino è solo
    "scaricato", la lettura ne fa parte;
  - ricerca locale senza AI;
  - un volantino si legge una volta e vale per tutte le località;
  - i volantini scaduti si cancellano 7 giorni dopo la scadenza.
- Modello e lettura scelti il 15/10: Qwen3-VL 4B in locale; solo nome e prezzo
  finale, non il prezzo barrato; pagine a 1024 px.
- Il numero di pagina viene dalla lettura stessa, una pagina alla volta, e non
  dall'API del visualizzatore di dc (`flyer_gibs`). Il link è quello del
  visualizzatore di dc a quella pagina (19/10).
- Confronto dei nomi: tutte le parole cercate, in qualunque ordine, senza
  badare a maiuscole e accenti. C'è già (`matches` in `flyers.ts`).
- Prezzo massimo confrontato col prezzo finale così com'è. Le unità (€/kg
  contro il pezzo) sono rimandate.
- Approvati con "se pensi sia migliore procedi" (12/12):
  - chiave `flyerId`;
  - scadenza dal blocco `Article`;
  - miniatura rimandata;
  - la nuova ricerca sostituisce quella di oggi;
  - le tabelle descritte sopra.
- Approvati con "proviamo" (12/12): lettura dentro l'API, Ollama nel progetto
  avviato da `bun run dev`, disposizione della pagina Risultati.
- Livelli di risorse Basso, Medio e Alto come nella tabella sopra (13/12: "i
  livelli vanno bene").
- Pagine a 1024 px: il proprietario ha chiesto se un'immagine più piccola fa
  risparmiare tempo; misurato il 13/12, non lo fa (vedi "Lettura di un
  volantino").

Dell'implementatore (scelte qui):

- La pausa sotto gli 8 GB di memoria disponibile.
- La coda che si ferma quando Ollama non risponde.
- Annulla per i volantini in coda o in lettura.
- La ricerca che si ripete da sola quando finisce uno scaricamento.
- La scansione che sostituisce i volantini precedenti di quella località e di
  quelle insegne, togliendo solo i collegamenti.
- Le regole di dettaglio aggiunte dopo la lettura del revisore:
  - `scaduto` calcolato, ora italiana, giorno di scadenza compreso;
  - gli scaduti restano nella ricerca, con "Nascondi scaduti";
  - cosa entra nella ricerca e cosa si conta tra i "non ancora scaricati";
  - la spunta "nei risultati" solo nella pagina;
  - Annulla che interrompe la pagina in corso;
  - lo stato unico della coda (attiva, in pausa, ferma) con Riprendi;
  - la ripresa dopo un riavvio;
  - l'indirizzo salvato senza `sp`;
  - il totale delle pagine dai gruppi restituiti.
- La pulizia dei volantini mai scaricati.
- Il numero di pagina nella lista della spesa.
- La ripresa automatica della coda all'avvio dell'API è un lavoro in
  background come gli altri: parte da `dev.ts` e si spegne con
  `VOLANTINI_JOBS=off`. Un "Scarica" premuto dal proprietario funziona sempre.
- Si tolgono la ricerca in flusso (NDJSON, `searchId`, annullamento,
  `/search/cancel`), la lettura dei prodotti dal JSON-LD (`parseFlyerPage` per
  i prodotti, `fetchFlyerPage`) e la cache in memoria dei volantini senza
  prodotti.

## Vincoli (come in Volantini)

- Offline: niente cloud, niente deploy. Ollama e il modello girano su questo
  computer.
- Nessun test tocca il dc vero, il visualizzatore, le immagini o Ollama: tutto
  si passa come dipendenza finta. Gli e2e simulano le route dell'API nel
  browser (`apps/web/e2e/volantini-mock.ts`).
- I test col DB usano solo `risparmiocasa_test`.
- `packages/dc` resta senza dipendenze da Hono o dal DB. La lettura delle
  pagine (visualizzatore, immagini, Ollama, interpretazione delle righe) può
  stare lì o in un pacchetto suo.
- `services/api` e i pacchetti che importa usano solo sintassi TypeScript
  cancellabile (Node 26 la toglie da solo).
- Le route che fanno partire letture esterne (scansione, scaricamento)
  accettano solo il sito, come oggi: CORS più `sec-fetch-site` sulle scritture.
- `bun run check` resta verde, compresi i test API con `--throw-deprecation`.

## Fuori

- Miniature dei prodotti.
- Unità di misura e prezzo al chilo.
- Prodotti dal JSON-LD, in qualsiasi forma.
- Scaricamenti automatici, programmati o notturni.
- Modelli diversi da Qwen3-VL 4B, o modelli in cloud.
- Dismissione di `dove-conviene-scraper`.

## Lasciato all'implementatore

- Nomi esatti di tabelle, colonne e migrazione.
- Forma delle route e dei payload (JSON tipizzato con zod-openapi).
- Come la pagina segue l'avanzamento (interrogazioni periodiche o eventi dal
  server) e ogni quanto.
- La libreria per ridurre le immagini, purché il risultato stia in 1024×1024,
  in JPEG di qualità 70, senza ingrandire.
- Come preparare `.ollama/` in `dev:bootstrap` (copia da
  `~/.cache/dvc-extraction-test` se c'è, altrimenti il download di Ollama
  0.40.4 e del modello) e come lanciarlo da `bun run dev`.
- Se mostrare il tempo stimato accanto alle pagine lette.
- Dettagli dei componenti, purché il flusso e la disposizione siano quelli
  sopra.
