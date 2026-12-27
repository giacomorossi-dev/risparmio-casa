# Foto dei prodotti della Dispensa

## Intento

Ogni prodotto della Dispensa può avere una sua foto, caricata a mano: scelta dal disco (sul telefono anche scattata) o trascinata nella finestra del prodotto. Serve a riconoscere il prodotto a colpo d'occhio sulla scheda. Il perché è una mia lettura: il proprietario ha chiesto «l'immagine al prodotto», con una libreria per caricamento e trascinamento.

## Obiettivi

- Nella finestra del prodotto («Nuovo prodotto» / «Modifica prodotto») c'è un campo «Foto»:
  - senza foto: un'area tratteggiata «Trascina qui una foto» con il pulsante «Scegli una foto»;
  - con la foto: l'anteprima (96 px) con «Cambia foto» e «Togli foto».
- La foto si salva col pulsante di salvataggio della finestra. Annulla non cambia niente.
- **Anche in modifica**, non solo per un prodotto nuovo (richiesta del proprietario). «Modifica prodotto» apre con la foto che c'è già nell'anteprima. Da lì si fanno tre cose:
  - aggiungere una foto a un prodotto che non l'aveva;
  - cambiarla, scegliendone o trascinandone un'altra;
  - toglierla.

  Il Salva di «Modifica prodotto» manda la foto solo se è cambiata. Annulla lascia quella di prima.
- Sulla scheda, a sinistra del nome, c'è un quadrato di 64 px con gli angoli arrotondati e la foto che lo riempie (ritagliata, non schiacciata).
  - Senza foto c'è lo stesso quadrato, tinto, con l'icona di un pacco: le parti dell'interfaccia non spariscono secondo i dati.
  - La foto sta accanto al nome, quindi per i lettori di schermo è decorativa (`alt=""`).

## Non obiettivi

- Più foto per prodotto.
- Ritaglio o rotazione a mano.
- Incollare con Ctrl+V.
- Foto da un link o dai volantini.
- Foto nelle Offerte, nella Lista, in «Metti in dispensa» e in «Da controllare». Si aggiungono dopo, se servono.

## Anti-obiettivi

- Foto grandi che rallentano la pagina della Dispensa.
- Un'area di caricamento con un aspetto diverso dallo stile Morbido.
- Foto che il backup del database (`bun run db:backup`) non comprende.

## Approcci

| Approccio | Pro | Contro | Esito |
|---|---|---|---|
| **react-dropzone** | Solo la logica (trascinare, scegliere, scartare i file sbagliati): l'aspetto è nostro, coi componenti di `@rc/ui`. Piccola, aggiornata (20.2.3, dicembre 2026), compatibile con React ≥ 18. | L'area, l'anteprima e i messaggi vanno disegnati da noi. | **Scelto** dal proprietario. |
| Uppy (Dashboard) | Pannello completo: fotocamera, ritaglio, incolla, link. | Pesante, con un aspetto suo che stona con Morbido. Troppo per una foto per prodotto. | Scartato. |
| FilePond | Anteprima e ridimensionamento già pronti. | L'adattatore React (`react-filepond` 7.1.3) è fermo al 2024 e dichiara FilePond < 5, mentre l'attuale è la 5. | Scartato. |

## Come (decisioni)

**Libreria.** `react-dropzone` 20.x in `apps/web`, con `accept: { 'image/*': [] }` e un file solo.
- La radice dell'area serve solo a ricevere il file trascinato (`noClick`, `noKeyboard`).
- Si apre la scelta del file da un vero pulsante «Scegli una foto», che chiama `open()`. Così tastiera e lettori di schermo trovano un pulsante normale.
- L'area evidenzia quando ci passa sopra un file (`isDragActive`).

**Errori**, sotto l'area, letti dai lettori di schermo:
- «Questo file non è un'immagine.»
- «Non riesco a leggere questa immagine.» (per esempio un HEIC su un browser che non lo apre)

**Rimpicciolimento nel browser**, senza librerie, prima del salvataggio:
- `createImageBitmap(file, { imageOrientation: 'from-image' })` legge la foto girata per il verso giusto;
- poi la si disegna su un canvas con il lato lungo di al più 800 px (le immagini più piccole restano come sono);
- poi `canvas.toBlob('image/webp', 0.85)`. Se il browser non sa scrivere WebP, si tiene il tipo che restituisce (JPEG o PNG).
- La misura nuova è una funzione pura, con test.

**Salvataggio nel database.** Una tabella nuova `dispensa_product_images` in `@rc/db`, con una migrazione:
- `product_id` (chiave, riferimento a `dispensa_products`, cancellazione a cascata);
- `user_id`;
- `content_type`;
- `data` (bytea);
- `updated_at`.

Stando nel database, la foto è nel backup che si fa già.

**API** (`services/api/src/modules/dispensa`). Valgono le regole delle altre scritture: per utente (`c.get('userId')`) e `sec-fetch-site: cross-site` → 403.

| Chiamata | Cosa fa | Risposte |
|---|---|---|
| `PUT /api/dispensa/products/:id/image` | Riceve i byte della foto e sostituisce quella che c'era. | Tipo `image/webp`, `image/jpeg` o `image/png`, al più 1 MB. 404 se il prodotto non è dell'utente; 415 se il tipo è sbagliato; 413 se è troppo grande. |
| `DELETE /api/dispensa/products/:id/image` | Toglie la foto. | 404 se il prodotto non è dell'utente. |
| `GET /api/dispensa/products/:id/image` | Restituisce i byte col loro tipo. | `Cache-Control: private, max-age=31536000, immutable`: l'indirizzo cambia a ogni foto nuova. |

**Il prodotto nell'API.**
- `imageUrl` diventa l'indirizzo della foto (`/api/dispensa/products/<id>/image?v=<updated_at in ms>`), oppure `null`. Il web gli mette davanti `apiBaseUrl`, perché l'API sta su un'altra porta.
- Si tolgono la colonna `image_url` e il campo `imageUrl` di `DispensaProductInput`. Erano link esterni: il web non li usa e nel DB vero sono vuoti (1 prodotto, 0 link).

**Ordine al salvataggio.**
1. Si salva il prodotto (creazione o modifica).
2. Poi la foto: `PUT` se è nuova o cambiata, `DELETE` se tolta, niente se uguale.
3. Se la foto non va, il prodotto resta salvato e un avviso dice «Prodotto salvato, ma la foto non è stata caricata.»

Dopo, la Dispensa si rilegge come oggi, senza «Caricamento…».

**Test.**
- API col DB di test (`describeWithTestDb`):
  - `PUT`, `GET` e `DELETE`;
  - tipo sbagliato e file troppo grande;
  - prodotto di un altro utente;
  - cancellazione a cascata col prodotto;
  - `imageUrl` che cambia dopo un `PUT`.
- Unit: la misura del rimpicciolimento.
- E2e con l'API finta (`e2e/dispensa-mock.ts`):
  - scegliere un file e trascinarne uno, per un prodotto nuovo;
  - in modifica: aggiungere la foto a un prodotto che non l'aveva, cambiarla e toglierla (con il `PUT` o il `DELETE` giusto, e nessuna richiesta per la foto se non è cambiata);
  - anteprima, «Togli foto», Annulla che non cambia niente;
  - la foto sulla scheda e il segnaposto senza foto;
  - il messaggio per un file che non è un'immagine.

## Lasciato al builder

- Come scrivere il bytea con drizzle-orm 0.45 (per esempio con `customType`).
- Come mandare i byte: col client OpenAPI (`bodySerializer`) o con `fetch`.
- Il disegno esatto dell'area tratteggiata e dell'anteprima, nello stile Morbido (spaziature a multipli di 4 px).
- Dove mettere il codice del rimpicciolimento in `features/dispensa/lib/`.
