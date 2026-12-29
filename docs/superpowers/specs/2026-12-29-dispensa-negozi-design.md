# Dispensa: il negozio nel carico, dalle insegne dei Volantini

Data: 2026-12-29. Ramo `feat/dispensa-voci-varianti`. Approvato dal proprietario («si, procedi così»).

## Perché

Il proprietario: «nei prodotti bisogna togliere il negozio, quello si sceglie solo in fase di
aggiunta. inoltre la lista di negozi deve essere piu completa, dovremmo usare la lista con le
insegne dei volantini». Il negozio è un fatto del singolo acquisto, non della marca: la stessa
bottiglia si compra da Conad un giorno ed Eurospin un altro. E la lista dei negozi della
Dispensa (8 nomi scritti a mano) era un doppione, più povero, delle 953 insegne che i Volantini
hanno già.

## Cosa

- **Le confezioni non hanno negozio**: una confezione è pezzi + prezzo. La riga della marca e i
  menu non lo mostrano più. I negozi scritti sulle confezioni si perdono (scelta del
  proprietario); nessun carico ne aveva uno.
- **Niente lista dei negozi della Dispensa**: via `dispensa_stores`, le route `/stores`, la
  finestra «Negozi» e il suo pulsante.
- **Il negozio sta sul carico**: `dispensa_stock_movements` ha `retailer_slug` (l'insegna dei
  Volantini, se lo è) e `store_name` (il nome, sempre). L'API lo prende e lo dà come
  `store: { name, retailerSlug? }`, solo per i carichi.
- **«Carico…»**: il campo Negozio è una casella in cui si scrive e si sceglie (Combobox di
  shadcn/Base UI). Di partenza gli ultimi usati e poi le catene più diffuse; cercando, le insegne
  come nei preset (prima quelle che cominciano così); se nessuna si chiama così, in fondo
  «Usa «X»» per i negozi che non ci sono (Amazon, PiuMe, il mercato). Il negozio di partenza è
  l'ultimo usato. Svuotare il campo vuol dire nessun negozio.
- **«Metti in dispensa»** segna da sé l'insegna dello scontrino su ogni carico.

## Approcci considerati

1. **Insegne dei Volantini + nome libero, sul carico** (scelto): un elenco completo che c'è già,
   e i negozi che mancano si scrivono. Costo: il negozio di un carico è testo + slug, non un
   riferimento; rinominare un'insegna non lo cambia (il nome resta quello di allora, va bene per
   uno storico).
2. **Tenere `dispensa_stores` e riempirla dalle insegne**: due liste da tenere allineate, e i
   negozi della Dispensa resterebbero da gestire a mano. Scartato.
3. **Solo le insegne, senza nome libero**: Amazon e PiuMe, che il proprietario usa, non ci sono.
   Scartato.

## Scelte mie

- Solo le catene (`kind: 'store'`, o sconosciuto), non le marche (Barilla, Garnier: 209 voci).
- Gli ultimi 5 negozi usati stanno nel browser (localStorage `rc:dispensa:negozi`), come le
  preferite delle Utilità: l'app ha un utente solo, in locale.
- Al più 50 risultati nella ricerca: l'elenco intero nel menu sarebbe lento e illeggibile.
- La casella non ha la × per svuotarla (quella del registro non ha un nome per i lettori di
  schermo e non si raggiunge da tastiera): si svuota cancellando il testo.

## Fuori

Statistiche per negozio (dove compro cosa, a che prezzo): i dati ora ci sono, la pagina verrà.
