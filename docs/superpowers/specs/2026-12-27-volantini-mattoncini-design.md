# Volantini — «Cosa cercare» a mattoncini

Data: 2026-12-27. Approvato dal proprietario («ok» alla variante B, poi «costruiamo, poi aggiustiamo»).

## Perché

Il campo «Cosa cercare» della finestra del prodotto vuole una sintassi scritta a mano (`or`, `-parola`,
virgolette): un utente medio non la conosce e non la scrive. Al suo posto un costruttore a mattoncini,
come i filtri multipli: ogni parola è un mattoncino che si cambia o si toglie con un clic.

## Cosa si vede

```
Cosa cercare
  Deve contenere
    [spaghetti ×] o [penne ×] o [fusilli ×]   + oppure
    [integrale ×]                             + oppure
    + Aggiungi una parola
  Non deve contenere
    [glutine ×]   + Aggiungi
```

- **Deve contenere**: una riga per gruppo. Ci devono essere tutti i gruppi; in un gruppo basta una delle
  alternative (variante B scelta dal proprietario: i volantini scrivono «Spaghetti Barilla», non «pasta»).
- **Non deve contenere**: le parole che escludono un'offerta, qualunque cosa trovi il resto.
- Un mattoncino con più parole («latte intero») le vuole una dopo l'altra (oggi: le virgolette).
  *Scelta mia*: è quello che ci si aspetta scrivendo due parole nello stesso mattoncino.
- Clic sul mattoncino → si modifica sul posto (Invio o uscendo salva, Esc annulla, vuoto e Invio lo toglie; vuoto e uscendo resta com'era, perché un mattoncino tolto mentre si clicca altrove sposterebbe gli altri sotto il puntatore);
  × lo toglie. «+ oppure», «+ Aggiungi una parola», «+ Aggiungi» aprono un campo piccolo: Invio aggiunge e
  il campo resta aperto per la parola dopo, Esc lo chiude, uscendo con del testo aggiunge.
- Un prodotto nuovo parte dal nome (una parola per gruppo: «latte intero» → [latte] e [intero], come oggi)
  e lo segue finché non si tocca un mattoncino; rinominando, i mattoncini restano.
- Sotto resta la regola in chiaro e quante offerte trova.

## Come si salva

Niente cambia nel DB né nell'API: resta `ProductQuery.expression`, una stringa. *Scelta mia*: la sintassi
si estende con le parentesi per i gruppi: `(spaghetti or penne) integrale -glutine "latte intero"`.
`ParsedRule` diventa una congiunzione di gruppi (`all`: in ogni gruppo basta un termine) più gli esclusi
(`none`). Le espressioni vecchie con `or` fuori dalle parentesi (importate da dove-conviene) valgono come
prima: l'alternativa di gruppi si distribuisce in gruppi equivalenti, togliendo a ogni passo quelli che ne
contengono un altro; se restano più di 64 gruppi vale la prima alternativa, che cerca di meno e mai di più. Un
nome senza espressione si legge com'era: le sue parentesi non fanno gruppi. Un mattoncino il cui testo comincia con `-`, contiene virgolette o parentesi, o è la parola `or`,
si salva ripulito o tra virgolette, così la stringa si rilegge uguale.

## Fuori

Niente parentesi annidate, niente "non" dentro un gruppo (l'esclusione vale per tutta la regola, come oggi).
