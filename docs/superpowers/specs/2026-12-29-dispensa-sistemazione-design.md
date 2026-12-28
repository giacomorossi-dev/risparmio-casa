# Dispensa: nomi, categorie e pagina più leggibile

Data: 2026-12-29. Ramo `feat/dispensa-voci-varianti` (continua voci e varianti, non ancora su main).

## Perché

Il proprietario: «è un po' confusionaria la pagina, soprattutto tra voci, prodotti, categorie
e sezioni», e «c'è tanta roba da vedere e non è ben delineata». Dopo la prova (artefatto
«Dispensa — proposta di sistemazione»): «molto meglio»; le categorie della dispensa si
personalizzano con icona, nome e colore, la solita palette; l'ordine lo sceglie lui; una
colonna sola, niente colonne affiancate. Poi «lavora direttamente».

## Obiettivi

- **Una parola per cosa**, nell'interfaccia:
  - **Categoria** (Cucina, Lavatrice…) al posto di «sezione»;
  - **Prodotto** (Detergente piatti) al posto di «voce»: quello che serve in casa;
  - **Marca** (Svelto 3 l) al posto di «variante»: quello che si compra.
- **Categorie della Dispensa** con icona, nome e colore (le icone e i pastelli delle categorie
  dei Volantini) e un **ordine scelto**: la pagina le mostra in quell'ordine.
- **Pagina in una colonna**, con meno da leggere: una riga per prodotto, i dettagli delle
  marche a richiesta.

## Non obiettivi

- Unire le categorie della Dispensa con quelle dei Volantini (approccio B, scartato per ora).
- Rinominare tabelle, API e identificatori del codice (`group` = prodotto, `product` = marca,
  `section` = categoria restano: lo dice CLAUDE.md).
- Trascinare per ordinare: si ordina con le frecce (vanno da tastiera, niente librerie).

## Approcci

- **A. Categorie solo della Dispensa** (scelto, il proprietario ha lasciato decidere): le
  sezioni prendono icona, colore e posizione; i Volantini non cambiano. Le due liste
  rispondono a domande diverse (dove lo usi in casa / che spesa è). Unire dopo resta
  possibile: stesse icone, stessi colori.
- **B. Una lista sola per il sito**: 13 categorie in comune, l'ordine anche nella Lista e
  nelle Offerte; ma categorie vuote in tutte e due le app e i dati dei Volantini da toccare.
- **C. B più la parte 2** (preset ↔ prodotto): troppo per un passo solo.

## Il design

### Categorie

- `dispensa_sections` riceve `icon` (una di `CATEGORY_ICONS`), `color` (una di
  `CATEGORY_COLORS`) e `position`. La migrazione mette le posizioni in ordine alfabetico e
  icona e colore alle 8 categorie vere (Cucina posate/albicocca, Igiene corpo gocce/lavanda,
  Igiene dentale brillantini/cielo, Lavastoviglie pentola/acqua, Lavatrice lavatrice/pervinca,
  Pulizia casa casa/menta, Pulizia pavimenti spazzola/salvia, Pulizia sanitari vasca/rosa;
  le altre pacco/grigio).
- API: `GET /sections` in ordine di posizione; `POST` con nome e, se si vuole, icona e
  colore (va in fondo); `PATCH` con nome, icona o colore; `PUT /sections/order` con gli id
  di tutte le categorie dell'utente nel nuovo ordine (un elenco diverso: 409, il browser
  rilegge).
- Finestra «Categorie» (al posto di «Sezioni»): una riga per categoria nell'ordine della
  pagina, col segno (icona nel suo colore), il nome, ↑ e ↓ (alle estremità spenti ma col
  fuoco), «Modifica» ed «Elimina». «Modifica» e «Nuova categoria» aprono la stessa
  finestrella dei Volantini (icona, nome, colori), resa comune. Eliminando: «I suoi N
  prodotti restano, senza categoria.».
- Il segno, le icone e i pastelli diventano comuni (`apps/web/src/components/category/`, le
  variabili `--cat-<colore>-bg/-fg` caricate su tutto il sito).

### Pagina

- In cima: «Nuovo prodotto», «Categorie», «Negozi»; sotto la ricerca («Cerca un prodotto»,
  nel nome del prodotto e nelle marche) e «Mostra: Tutti · Ti servono N · Da controllare N».
  «Da controllare» mostra l'elenco di oggi (`ToCheck`) al posto delle categorie; il riquadro
  sempre aperto sparisce.
- Una colonna (larghezza di lettura), una scheda per categoria nell'ordine scelto: testata
  nel colore della categoria con l'icona, il nome e «N prodotti · N ti servono»; «Senza
  categoria» in fondo solo se ha prodotti. Con un filtro o una ricerca, una categoria senza
  risultati resta e lo dice.
- Una riga per prodotto: foto (della prima marca che ne ha una), nome (link alla sua pagina),
  «ti serve!», sotto la marca e la confezione (una marca), «N marche: A, B» o «Nessuna marca»;
  a destra il livello in una pillola colorata e il totale; a pezzi con una marca sola −1/+1
  nella riga; a occhio il menu del livello; il menu ⋯ (Aggiungi una marca, Modifica prodotto,
  Elimina prodotto) e la freccia che apre le marche.
- Aperte, le marche: titolo (link alla pagina della marca), ⭐/💸, «più conveniente», prezzo,
  prezzo per unità, negozio, Extra; −1/+1 se le marche sono più di una; il loro ⋯ (Carico…,
  Modifica, Elimina); in fondo «Aggiungi una marca». Tornando da una marca la sua riga è aperta.

### Nomi altrove

- Indirizzi: `/dispensa/prodotto/nuovo`, `/dispensa/prodotto/$id` (il prodotto),
  `/dispensa/marca/nuova?prodotto=<id>`, `/dispensa/marca/$id`.
- Pagine, finestre, avvisi, «Metti in dispensa» («Nuovo prodotto «X»»), Offerte («… (2
  marche)»), «Da controllare»: le parole nuove.

## Lasciato a chi costruisce

Disposizione esatta delle righe sul telefono, testi minori, componenti shadcn da usare.
