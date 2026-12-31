# Da testare

Cosa è cambiato senza scrivere né lanciare i test (unitari ed end-to-end), e cosa controllare.

Durante il lavoro girano solo lint e typecheck. I test si scrivono e si lanciano a blocchi:
nei momenti morti, o prima di unire su main. Il pre-push lancia `bun run check`, test
compresi, quindi l'unione aspetta il blocco che li rimette a posto. Fatto un blocco, le sue
voci si tolgono da qui.

Come si lanciano: unitari `cd apps/web && bunx vitest run <file>`; e2e
`cd apps/web && bun run build && bunx playwright test e2e/<spec> --reporter=line` (tutti:
`bunx playwright test`); tutto insieme `bun run check` dalla radice.

## Ancora da guardare a mano (Dispensa, ramo `feat/dispensa-voci-varianti`)

Il blocco del 2026-12-29 ha scritto e lanciato i test di tutto il ramo (colonna, nome della
marca, confezioni, negozio nel carico, −1/+1 sulle marche, «Terminato» e «Da comprare»,
breadcrumb, pulsanti del colore dell'app). Restano da provare a mano, sul DB vero:

- un carico salvato con il negozio (in «Carico…»), e «Metti in dispensa» dopo una spesa vera
  con l'insegna dello scontrino;
- le 8 categorie con le loro icone e i loro colori, in chiaro e in scuro;
- un prodotto con 3 marche (WC Disincrostante): si apre, mostra i prezzi, «più conveniente»;
- il telefono (390 px): livello e scorta sotto il nome, niente esce dalla scheda.

## «Scarica CSV» nella Dispensa

In cima alla Dispensa «Scarica CSV» scarica i prodotti mostrati (ricerca e «Mostra»), una riga
per confezione. La regola di cosa si mostra ora è una sola (`isShown`), anche per le schede e per
«Da controllare». I test unitari (`csv.test.ts`, `stock.test.ts`) e gli e2e
(`dispensa-pagina.spec.ts`) ci sono. Resta da provare:

- a mano: aprire il file in Excel e in LibreOffice in italiano (colonne, decimali, accenti).

Nota: gli e2e non passano dal typecheck (`apps/web/tsconfig.json` include solo `src/`), e
`home.spec.ts`, `volantini-mock.ts` e `volantini.spec.ts` hanno errori di tipo da prima di
questo ramo (Playwright li esegue lo stesso).
