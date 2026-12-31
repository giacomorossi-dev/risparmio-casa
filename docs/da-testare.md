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

## «Scarica CSV» nella Dispensa (issue #6)

Cosa è cambiato: in cima alla Dispensa c'è «Scarica CSV» (`DownloadCsv.tsx`, `lib/csv.ts`);
ricerca e «Mostra» passano da una regola sola (`passesFilter` in `lib/stock.ts`), usata dalle
categorie, da «Da controllare» (`ToCheck` riceve i prodotti già scelti) e dal file.

Unitari da scrivere (`lib/csv.test.ts`, `lib/stock.test.ts`):

- `passesFilter`: `all`, `needed` e `check`, ognuno con e senza ricerca;
- BOM, intestazione, `;`, `\r\n` anche in fondo; una riga per confezione, nell'ordine di
  `groupSections`, «Senza categoria» in fondo;
- 2 litri, singola a 1,50 € e pacco da 4 a 5,20 €: due righe, 0,75 e 0,65, stessa scorta;
- senza prezzo, quantità o unità: cella vuota e prezzo per unità vuoto; prezzo zero «0,00»;
  1234,5 → «1234,50»; un prezzo per unità si ferma a 4 decimali;
- a pezzi senza marche: solo categoria, prodotto e «Terminato»; scorta finita 0; a occhio
  scorta vuota e livello (vuoto se mai scelto);
- testi con `;`, virgolette e a capo; `=1+1` → `'=1+1`, anche con `+`, `-`, `@`, tabulazione
  e ritorno a capo;
- nome del file alle 00:30 del 31 dicembre 2026: «dispensa-2026-12-31.csv».

E2e da scrivere (`e2e/dispensa-pagina.spec.ts`):

- il file scaricato con ricerca, «Da comprare» e «Da controllare», a marche chiuse; cercando
  una marca di un prodotto che ne ha due ci sono entrambe e l'avviso dice «Scaricato 1 prodotto»;
- nessun prodotto mostrato: spento, «Niente da scaricare», e si riaccende cambiando i filtri;
- durante la lettura e dopo una lettura fallita: spento, senza «Niente da scaricare»;
- `URL.createObjectURL` che fallisce: «Il file non si è creato: riprova», pulsante acceso;
- a 390 px il pulsante si legge per intero; «Da controllare» sposta il fuoco come prima.

A mano: aprire il file in Excel e in LibreOffice in italiano (colonne, decimali, accenti).

## Note

Gli e2e non passano dal typecheck (`apps/web/tsconfig.json` include solo `src/`), e
`home.spec.ts`, `volantini-mock.ts` e `volantini.spec.ts` hanno errori di tipo da prima di
questo ramo (Playwright li esegue lo stesso).
