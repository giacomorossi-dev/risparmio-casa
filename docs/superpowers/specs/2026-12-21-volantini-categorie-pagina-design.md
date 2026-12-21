# Volantini: una pagina per le categorie

Stato: proposta, da approvare. Data: 2026-12-21. Segue
`2026-12-21-volantini-categorie-design.md`: cambia solo dove e come si gestiscono
le categorie; dati, API, raggruppamenti di Offerte e Lista restano quelli.

## Perché

La finestra "Categorie" è pesante. Modificare una categoria apre il modulo
dentro l'elenco (55 icone e 12 colori, circa 500 px in più). In fondo c'è un
menu per prodotto, che con 30 prodotti diventa un muro. Il proprietario vuole
due cose: modificare una categoria in un passaggio a sé, compatto, e assegnare
con selezione multipla (ne spunto 30 e do loro una categoria).

## Strade considerate

- **A. Finestra con due schede (Categorie | Assegna).** Resti nelle Offerte, ma
  con tanti prodotti si scorre dentro una finestra stretta.
- **B. Una pagina sua, `/volantini/categorie` (scelta del proprietario).** C'è
  spazio per tanti prodotti sul PC, dove si fa questo lavoro; sul telefono va in
  colonna.

## Come funziona

**Pagina `/volantini/categorie`** (dentro il layout di Volantini, come
`/volantini/importa`; titolo "Categorie · Volantini · Risparmio Casa"). Ci porta
il pulsante "Categorie" nella riga Prodotti del preset, che non apre più una
finestra. In alto c'è il link per tornare a Volantini.

1. **Le categorie.** Un elenco compatto: segno, nome, quanti prodotti ha, ✎.
   Sotto ci sono "Nuova categoria" e, senza nessuna categoria, "Aggiungi le
   categorie di esempio".
2. **I prodotti.** Tutti i prodotti dei preset, una volta sola per nome, in
   ordine alfabetico. Ogni riga ha la spunta, il nome e la categoria (o "—").
   - Sopra: la ricerca per nome e il filtro "Tutte / Senza categoria / <una
     categoria>".
   - "Seleziona tutti" spunta quelli visibili.
   - Con almeno una spunta compare una barra ferma in basso: "N scelti ·
     Assegna a ▾ · Togli la categoria · Annulla la scelta". Dopo l'assegnazione
     le spunte si tolgono e la pagina dice cosa ha fatto ("12 prodotti in
     Alimenti").
   - Le spunte restano quando si cambia filtro.
   - Senza prodotti nei preset la pagina lo dice e rimanda alle Offerte.

**Modifica di una categoria: una finestrella sua**, aperta da ✎ o da "Nuova
categoria":
```
Modifica categoria        ×
[🥕] [Alimenti          ]
● ● ● ● ● ● ● ● ● ● ● ●
Cancella     Annulla  Salva
```
- L'icona è un pulsante: la griglia delle icone si apre in un riquadro solo
  quando lo tocchi.
- "Cancella" chiede conferma sul posto e c'è solo per una categoria che esiste.
- Le regole restano quelle di oggi: nome obbligatorio, al più 40 caratteri,
  unico senza maiuscole né accenti.

**Il prodotto nel preset.** Resta la scelta della categoria nel suo editor.
"Gestisci le categorie…" porta alla pagina. *Scelta mia:* dentro la finestra di
modifica del preset quel link non c'è, perché uscire dalla pagina perderebbe le
modifiche al preset non salvate.

Le modifiche si salvano subito, come oggi (`changeCategories`). La finestra
`CategoriesDialog` sparisce.

## Prove

- E2e sulla pagina:
  - assegnare in blocco 3 prodotti, e controllare il PUT `/categories` e i segni
    nelle Offerte;
  - togliere la categoria a più prodotti;
  - la ricerca e il filtro "Senza categoria";
  - "Seleziona tutti" sui visibili;
  - la finestrella: nuova, modifica (icona dal riquadro), nome già usato,
    cancella con conferma;
  - sul telefono la pagina non scorre di lato.
- Gli e2e di oggi che usano la finestra si spostano sulla pagina.

## Lasciato al builder

Layout preciso (tabella sul PC, righe sul telefono), testi secondari e
aggiornamento di `CLAUDE.md`.
