# Volantini: categorie dei prodotti

Stato: proposta, da approvare. Data: 2026-12-21.

## Perché

Il proprietario vuole raggruppare i prodotti per tipo (Alimenti, Pulizia casa,
Igiene personale…) per due usi:

- **Offerte (sul PC, quando studia la spesa):** un terzo modo di raggruppare,
  accanto a "per prodotto" e "per negozio".
- **Lista della spesa (sul telefono, al supermercato):** dentro lo scontrino di
  ogni negozio, le voci raggruppate per categoria, per prendere insieme le cose
  dello stesso tipo.

Ogni categoria ha un nome, un'icona (Lucide) e un colore da una palette di
pastelli.

## Obiettivi

- Creare, modificare e cancellare categorie (nome, icona, colore).
- Dare una categoria a ogni prodotto dei preset; un prodotto ne ha al più una.
- Offerte: raggruppamento "Categoria".
- Lista della spesa: sottogruppi per categoria dentro ogni scontrino.
- Categorie e assegnazioni salvate nel database, così il telefono vede quelle
  create sul PC; le altre schede aperte si allineano come per i preset.

## Non obiettivi

- **Niente percorso del negozio.** Le categorie non seguono l'ordine dei reparti
  (deciso dal proprietario: nei negozi prodotti di tipo diverso stanno spesso
  vicini). Ordine alfabetico, "Senza categoria" in fondo.
- Niente categorie nelle singole offerte trovate: si danno ai prodotti del preset.
- Niente spesa per categoria negli Acquisti (si può aggiungere dopo: gli acquisti
  hanno già `query`).
- Niente sottocategorie.

## Da evitare

- Che un prodotto cambi categoria da un preset all'altro, o la perda quando lo
  si toglie dal preset mentre è ancora in lista.
- Che le categorie rendano la Lista più lunga per chi non le usa: senza nessuna
  categoria creata, Lista e Offerte restano come oggi.

## Strade considerate

1. **Elenco unico "prodotto → categoria" accanto alle categorie (scelta del
   proprietario).** La chiave è il nome del prodotto del preset, normalizzato come
   lo normalizza `sameRuleName` in `@rc/dc/model` (`foldWords(nome).join(' ')`:
   senza accenti, maiuscole e punteggiatura). *Mia scelta:* è la stessa regola che
   dice quando due prodotti del preset sono lo stesso, così "pane-integrale" e
   "pane integrale" hanno una categoria sola. Vale in tutti i preset e per le voci
   di Lista e Acquisti, che hanno `query`.
2. *Categoria dentro ogni prodotto del preset (`ProductQuery.category`).* Scartata:
   lo stesso "latte" in due preset potrebbe avere categorie diverse, e una voce in
   lista il cui prodotto è uscito dal preset perderebbe la categoria.
3. *Categoria sulle singole offerte.* Scartata: lavoro senza fine.

## Come funziona

### Dati

```ts
// @rc/dc/model, file nuovo product-categories.ts (logica pura, con test).
// Non categories.ts: c'è già, con le categorie dei volantini di dc.
interface ProductCategory {
  id: string;            // lo sceglie il browser, come per i preset
  name: string;          // 1–40 caratteri, unico senza maiuscole/accenti
  icon: CategoryIcon;    // uno dei nomi della selezione di icone
  color: CategoryColor;  // uno dei nomi della palette
}
interface ProductCategories {
  list: ProductCategory[];
  /** Nome prodotto normalizzato (vedi sopra) → id della categoria. */
  byProduct: Record<string, string>;
}
```

- Funzioni pure: `categoryOf(categories, productName)`, `assignCategory`,
  `renameProduct` (la categoria segue il nuovo nome: il nuovo nome prende quella
  del vecchio se non ne ha una; il vecchio resta, perché voci di Lista o altri
  preset possono ancora usarlo), `removeCategory` (toglie anche le assegnazioni),
  `byCategory` per raggruppare (alfabetico, "Senza categoria" in fondo).
- Cancellando una categoria i suoi prodotti tornano "Senza categoria".
- *Mia scelta:* `byProduct` non si ripulisce mai da solo (un nome vecchio può
  servire ancora a una voce in lista o a un acquisto); l'API ne accetta fino a
  5.000.

### Database e API

- **Mia scelta:** una riga per utente, tabella `volantini_categories`
  (`user_id` chiave, `list jsonb`, `by_product jsonb`), migrazione `0010`.
  Le categorie si salvano sempre intere, come i preset: una riga jsonb basta e
  rende il salvataggio atomico senza transazioni a più tabelle.
- `GET /api/volantini/state` aggiunge `categories` (vuote se la riga non c'è).
- `PUT /api/volantini/categories` sostituisce tutto. Lo schema zod rifiuta:
  id doppi, nomi doppi (normalizzati), icona o colore fuori dalle liste, nome
  vuoto o oltre 40 caratteri, più di 50 categorie, un'assegnazione a un id che
  non c'è. Valgono le regole delle altre scritture (`sec-fetch-site: cross-site` → 403).
- `isEmpty` (che permette l'importazione da dove-conviene) **non** conta le
  categorie: importare non le tocca.
- Client API rigenerato (`emit-openapi` + `generate`).

### Web: salvataggio e schede

- `useVolantini` tiene `categories` come preset e impostazioni: `useSavedState`
  con un saver suo (`savers.categories`), annuncio alle altre schede
  (`useOtherTabs`), rilettura in `refresh()` che aspetta anche questo saver.
- Rinominare un prodotto nel preset (oggi in `RuleEditor`/`RuleBar`) chiama
  `renameProduct` e salva le categorie.
- *Mia scelta:* scegliere la categoria di un prodotto si salva subito, anche dentro
  la finestra di modifica del preset (`PresetEditor`): "Annulla" della finestra
  annulla le modifiche al preset, non la categoria, perché le categorie valgono
  per tutti i preset.

### Palette e icone

- **Palette:** 12 pastelli con nomi italiani (rosa, pesca, albicocca, limone,
  menta, salvia, acqua, cielo, pervinca, lavanda, sabbia, grigio). Ognuno ha
  sfondo e testo per il tema chiaro e per lo scuro, come variabili CSS in
  `volantini.css` (`--vl-cat-<nome>-bg`, `--vl-cat-<nome>-fg`), contrasto del
  testo almeno 4,5:1 su entrambi.
- **Icone:** una selezione fissa di circa 48 icone Lucide adatte alla spesa
  (latte, uovo, carota, mela, pesce, carne, pane, formaggio, surgelati, bevande,
  vino, caffè, dolci, bambini, animali, detersivi, bagno, igiene, farmaci, casa…),
  importate una per una in un file solo (`components/categoryIcons.ts`), salvate
  col nome in kebab-case. Il builder verifica che ogni nome esista nella versione
  installata di `lucide-react`.
- Il segno di una categoria (`CategoryBadge`): l'icona in un cerchio del suo
  colore, più il nome dove c'è spazio.

### Web: dove si vede

- **Gestione (finestra "Categorie"):** si apre da un pulsante "Categorie" nella
  riga Prodotti del riquadro del preset (Offerte) e da "Gestisci le categorie…"
  nella scelta della categoria di un prodotto. Contiene:
  - l'elenco delle categorie, ognuna modificabile (nome, icona da una griglia,
    colore da una fila di cerchi) e cancellabile con conferma;
  - "Nuova categoria";
  - con nessuna categoria, il pulsante "Aggiungi le categorie di esempio"
    (Alimenti, Bevande, Surgelati, Pulizia casa, Igiene personale, Animali), con
    icone e colori già scelti; poi si modificano come le altre;
  - sotto, tutti i prodotti dei preset (nomi unici, alfabetici) ciascuno con la
    sua scelta di categoria: per assegnare in un colpo solo.
- **Un prodotto del preset:** nella finestrella che si apre toccandolo (dove oggi
  si rifinisce ricerca e prezzo massimo) c'è "Categoria" con le categorie e
  "Nessuna". Il chip del prodotto mostra l'icona della categoria nel suo colore.
- **Offerte:** "Raggruppa per" ha "Categoria" (valore `categoria` in `Grouping`
  e in `useOfferView`). Una sezione per categoria col suo segno, dentro le voci di
  tutti i prodotti di quella categoria, con la colonna Negozio come "per
  prodotto"; ordinamento come oggi. "Senza categoria" in fondo. Con nessuna
  categoria creata il pulsante "Categoria" non c'è (e un `categoria` salvato vale
  "per prodotto").
- **Lista della spesa:** dentro ogni scontrino, le voci raggruppate per categoria
  con un'intestazione piccola (segno + nome); categorie in ordine alfabetico,
  "Senza categoria" in fondo; dentro il gruppo l'ordine di oggi. Senza nessuna
  categoria creata, niente intestazioni. Totali e "Ho fatto la spesa" non cambiano.

### Prove

- Unitarie (`@rc/dc/model`): assegnazione, rinomina, cancellazione, raggruppamento,
  normalizzazione del nome, un'assegnazione a categoria inesistente ignorata.
- API: `PUT /categories` valido e i rifiuti dello schema; `GET /state` con e senza
  riga; `isEmpty` ignora le categorie. Con `describeWithTestDb`.
- Web (unitarie): `offerSections` con `categoria`; raggruppamento della Lista.
- E2e (API finta): creare una categoria e assegnarla a un prodotto; "Raggruppa per
  Categoria" nelle Offerte; sottogruppi nella Lista; rinominare un prodotto tiene
  la categoria; cancellare una categoria la toglie ai prodotti; due schede si
  allineano; sul telefono la Lista mostra i sottogruppi.
- Il finto server delle e2e (`volantini-mock.ts`) impara `PUT /categories` e
  `categories` nello stato.

## Lasciato al builder

- Il layout esatto della finestra Categorie e della griglia delle icone.
- Le tinte precise della palette (rispettando contrasto e tema scuro).
- L'elenco preciso delle ~48 icone.
- I testi secondari (etichette, messaggi vuoti), in italiano come il resto.
- Aggiornare `CLAUDE.md` (sezione Volantini).
