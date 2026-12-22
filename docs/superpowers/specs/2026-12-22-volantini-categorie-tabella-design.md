# Volantini: categorie e prodotti in una data table

Stato: proposta, da approvare. Data: 2026-12-22. Rifà la parte visiva della
pagina `/volantini/categorie` (`2026-12-21-volantini-categorie-pagina-design.md`).
Logica, dati e flussi restano gli stessi, salvo il limite delle categorie e il
modo di cancellarle.

## Perché

La pagina usa righe a scheda e regge una ventina di elementi. I prodotti dei
preset però possono essere centinaia, e lì quelle righe diventano un muro da
scorrere. Il proprietario chiede componenti shadcn e un'interfaccia pensata per
tanti elementi: una data table, o almeno riquadri che scorrono al loro interno.

## Strade considerate

- **A. Categorie a sinistra, data table dei prodotti a destra (scelta del
  proprietario).** Le categorie fanno da indice e da riepilogo; la tabella serve
  a spuntare e assegnare in blocco.
- **B. Due schede, Categorie e Prodotti, con una tabella ciascuna.** Si perde il
  colpo d'occhio "tocco Alimenti, vedo i suoi prodotti".
- **C. Due riquadri che scorrono, con righe fitte, senza data table.** Niente
  colonne né ordinamento.

## Decisioni del proprietario

- Strada A.
- Al più **25 categorie** (oggi 50): cambia `MAX_CATEGORIES` in `@rc/dc/model`,
  e così la validazione dell'API. Nel DB di sviluppo ce ne sono 6.

## Come funziona

**Sul computer** (da `lg` in su) le due colonne stanno affiancate, alte uguali e
fisse; ciascuna scorre al proprio interno e la pagina non si allunga.
```
Categorie                   │ [🔍 Cerca prodotto]              312 prodotti
 Tutti              312     │ ☐  Prodotto ▲             Categoria ▾
 Senza categoria     58     │ ☐  acqua frizzante        ● Bevande
 ● Alimenti         120  ⋯  │ ☑  burro                  ● Alimenti
 ● Bevande           34  ⋯  │ …  (scorre dentro, intestazione ferma)
 [+ Nuova categoria]        │ 12 scelti · [Assegna a ▾] [Togli] [Annulla]
```

**Pannello delle categorie** (`ScrollArea`):
- "Tutti", "Senza categoria" e poi le categorie in ordine, ognuna col numero dei
  suoi prodotti.
- Toccarne una filtra la tabella; quella attiva è evidenziata (`aria-pressed`).
- Ogni categoria ha un menu "⋯" (`DropdownMenu`) con Modifica e Cancella.
- Cancella chiede conferma in una finestra di avviso (`AlertDialog`): "Cancellare
  «X»? I suoi prodotti restano senza categoria." Il pulsante Cancella esce dalla
  finestrella di modifica, così c'è un solo modo di cancellare.
- Sotto: "Nuova categoria", nascosto a 25 categorie. Con nessuna categoria: "Aggiungi
  le categorie di esempio".
- La finestrella di modifica resta com'è: icona nel riquadro, nome, colori.

**Tabella dei prodotti** (la data table di shadcn: `Table` di `@rc/ui` più
`@tanstack/react-table` 9, l'ultima stabile):
- Colonne: la spunta; "Prodotto" e "Categoria", ordinabili dall'intestazione.
  Si parte per prodotto, A→Z; ordinando per categoria, chi non ne ha va in fondo.
- Sopra: la ricerca per nome e quanti prodotti si vedono.
- La spunta nell'intestazione sceglie tutti i prodotti filtrati, o li toglie; se
  ne è scelto solo qualcuno appare a metà.
- Toccare una riga la spunta.
- La tabella scorre dentro il suo riquadro, con l'intestazione ferma.
  *Scelta mia:* niente pagine, perché con le pagine non si vede cosa è spuntato
  nelle altre. Qualche centinaio di righe non pesa; la virtualizzazione si
  aggiunge solo se un giorno servirà.
- In fondo al riquadro, fuori dalla parte che scorre, c'è sempre la riga delle
  azioni: "N scelti · Assegna a ▾ · Togli la categoria · Annulla la scelta"
  (spenta senza spunte). Dopo un'azione la pagina dice cosa ha fatto.
- Restano le regole di oggi:
  - le spunte restano cambiando filtro o ricerca;
  - un prodotto sparito dai preset perde la spunta e non riceve nulla;
  - senza prodotti la pagina rimanda alle Offerte (`Empty` di shadcn).

**Sul telefono** (sotto `lg`) c'è una colonna sola. *Scelte mie:*
- Al posto del pannello, sopra la tabella, c'è il menu "Categoria" (stesso
  filtro) più un pulsante "Categorie" che apre una finestra con lo stesso
  pannello, per modificare e creare.
- La tabella scorre sempre nel suo riquadro, con le colonne spunta, prodotto e
  categoria (solo il segno, senza il nome).
- La pagina non scorre di lato.

**Componenti shadcn nuovi** (variante Base UI, CLI `shadcn add`, ciascuno col suo
wrapper in `packages/ui/src/components/`): `scroll-area`, `dropdown-menu`,
`alert-dialog`, `input-group` (la ricerca con la lente).

## Prove

E2e, che sostituiscono quelli della pagina di oggi:
- filtro dal pannello, con i conteggi;
- spunta dell'intestazione su tutti i filtrati e a metà;
- ordinamento per categoria;
- assegnare e togliere in blocco;
- riga che si spunta toccandola;
- Cancella dal menu con conferma;
- la finestrella senza Cancella;
- 25 categorie senza "Nuova categoria";
- il telefono senza scorrimento di lato, con filtro dal menu e gestione nella
  finestra;
- la tabella scorre dentro il riquadro con 300 prodotti e la pagina non si
  allunga.

Più il test dell'API con 26 categorie rifiutate.

## Lasciato al builder

Altezza esatta dei riquadri, larghezza del pannello, testi secondari, e
l'aggiornamento di `CLAUDE.md`.
