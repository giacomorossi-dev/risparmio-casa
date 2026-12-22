# Volantini: la scheda Volantini in tabella

Approvato il 2026-12-22 ("si, vai").

## Perché

Nella scheda Volantini le copertine sono troppo grandi: con 32 volantini se ne vede una dozzina per
schermata sul computer e due per riga sul telefono (circa 8 schermate). Il proprietario vuole
copertine piccole e una resa più a tabella, per avere tutte le voci in vista.

## Cosa

- **Computer (da `md`, `useWide`)**: una tabella (Table di shadcn), una riga per volantino. Colonne:
  miniatura (circa 36×48 px, cliccarla apre il volantino come ora: doppione di "Apri", fuori dalla
  tastiera e dai lettori di schermo), Negozio (logo + nome), Volantino (titolo; sotto, piccolo,
  "saltato da pag. N" o l'errore in rosso), Fino al (data), Stato, azioni ("Apri" e, se c'è, l'azione:
  Leggi / Annulla / Riprova / Leggi comunque). Ordinabile da intestazioni per Negozio (di partenza,
  poi titolo) e per Fino al (senza data in fondo); un clic sulla stessa inverte.
- **Telefono**: righe compatte (circa 60 px): miniatura a sinistra; negozio e "fino al" in piccolo,
  titolo, stato su righe brevi; "Apri" e l'azione a destra. Niente ordinamento sul telefono: per
  negozio.
- **Stato**: le stesse etichette di oggi (Pagina N di M con la barra, In coda, Scaduto, Non è spesa,
  Lettura non riuscita, Annullato, Da leggere) più "Letto" per i letti, che oggi non avevano
  etichetta. Stessi colori: giallo i saltati, rosso la coda.
- Scaduti e saltati restano spenti (miniatura grigia e sbiadita).
- Restano uguali: filtri in alto (negozio, Tutti / Letti / Saltati…), coda, ricerca automatica,
  pulsanti, nomi accessibili delle azioni ("Apri il volantino …", "Leggi …", la barra "Pagine lette
  di …").

## Approcci considerati

- **Tabella sul computer, righe compatte sul telefono** (scelto): come le Offerte, una sola delle due
  nel DOM.
- Copertine più piccole nella griglia di oggi: le voci restano sparse, non si leggono in colonna.
- Sezioni per negozio come nelle Offerte: con 1–5 volantini per negozio ripeterebbero solo il nome.

## Lasciato a chi costruisce

Larghezze delle colonne, spaziature, intestazione ferma o no. Scelta mia: l'ordinamento non si
ricorda nel browser (con 30 voci non serve), e `SortHeader` passa in `components/` per servire anche
alla tabella delle Categorie.
