# Dispensa: un prodotto per riga, come il foglio

Data: 2026-12-28. Approvato dal proprietario: «iniziamo poi aggiustiamo» (strada: tabella per sezioni, import una tantum che sostituisce il «Detergente piatti» di prova, sezioni al posto dei tag).

## Perché

Il proprietario tiene la casa in un foglio («Prodotti casa.xlsx», foglio «Cucina», esportato in `Prodotti casa - Cucina.csv`): sezioni (Cucina, Lavastoviglie, Lavatrice…) e, per ogni riga, foto, ⭐/💸, scorta, marca, nome, unità, quantità per confezione, prezzo, prezzo unitario, extra, negozio. Vuole che la Dispensa abbia quella forma e pensa i prodotti **uno per uno**: «latte da 500 ml è un altro prodotto dal latte da 1 L, ognuno ha un nome, una size, una marca». Vuole anche partire dai dati del foglio invece di riscriverli.

## Obiettivi

- Un prodotto = una riga del foglio: nome, marca, quantità per confezione e unità, prezzo, negozio, ⭐ Qualità / 💸 Risparmio, extra, sezione, scorta (a pezzi o a occhio, com'è oggi) e foto. Il prezzo unitario si calcola.
- Le opzioni d'acquisto spariscono: i loro campi sono del prodotto.
- Sezioni al posto dei tag: una per prodotto (o nessuna), con nome soltanto.
- La pagina è una tabella divisa per sezioni, come il foglio; sul telefono righe compatte.
- Import una tantum del foglio «Cucina», foto comprese, al posto del contenuto di adesso.

## Non obiettivi

- Nessuna funzione «Importa dal foglio» nell'app: l'import è un programma lanciato una volta, fuori dal repo.
- Gli altri fogli del file (Carta igienica, Lavatrice, Sheet4) non si importano.
- Niente unità controllate con conversioni (ml → l): l'unità resta testo libero come nel foglio.
- «Metti in dispensa» e il «ti serve» delle Offerte restano com'erano (collegamento per nome del prodotto del preset → una voce); cambia solo come si chiamano le voci nel menu.

## Anti-obiettivi

- Perdere dati: le opzioni esistenti diventano prodotti, i tag diventano sezioni, la descrizione va in Extra.
- Una tabella illeggibile: con 58 prodotti si deve poter confrontare a colpo d'occhio, come nel foglio.

## Strade considerate

| Strada | Com'è | Esito |
|---|---|---|
| Prodotto piatto | Le opzioni si fondono nel prodotto; ogni riga è un prodotto | **Scelta**: è quello che chiede il proprietario |
| Prodotto + una sola opzione | Si tiene la tabella delle opzioni con un'opzione per prodotto | Scartata: una finta che complica tutto |
| Nome + varianti con scorta | Un prodotto generico e le marche come varianti con scorta propria | Scartata dal proprietario: prodotti granulari |
| Schede per sezione | Le schede di oggi raggruppate | Scartata: con 58 prodotti la pagina è lunghissima e non si confronta |
| Pagina «Importa dal foglio» | Import nel browser, riusabile | Scartata: si usa una volta sola |

## Dati

- `dispensa_sections` (nuova): `id`, `user_id`, `name`, `created_at`. Nasce dai tag (stesso id, `label` → `name`; il colore si perde).
- `dispensa_products` guadagna: `brand`, `package_qty` (numeric 12,4), `package_price` (numeric 12,4), `store_id` (→ negozi, set null), `choice` (enum `dispensa_choice`: `quality` | `saving`), `note` (Extra), `section_id` (→ sezioni, set null). `unit` diventa facoltativa. Perde `description`.
- Si tolgono `dispensa_product_options`, `dispensa_product_tags`, `dispensa_tags` e `dispensa_stock_movements.option_id`.
- Migrazione in due passi, per non far chiedere a drizzle-kit se un campo è rinominato: **0016** aggiunge tutto e copia i dati, **0017** toglie il vecchio. Copia: sezione = il primo tag del prodotto per nome; la descrizione va in `note`; l'opzione più vecchia va nel prodotto (stelle 3 → ⭐, 1 → 💸, 2 → nessuna; la sua nota vince sulla descrizione); ogni altra opzione diventa un prodotto a sé (stesso nome, unità, sezione; a pezzi, senza scorta né foto).

## API

- `GET/POST/PATCH/DELETE /api/dispensa/sections` (`{ name }`, 1–60 caratteri) al posto di `/tags`. Cancellata una sezione, i suoi prodotti restano senza sezione.
- Prodotto in ingresso: `name` (1–120, obbligatorio), e facoltativi `brand` (≤120), `packageQty` (> 0), `unit` (≤40), `packagePrice` (≥ 0), `storeId`, `choice`, `note` (≤240), `sectionId`, `tracking`, `level`. In modifica i facoltativi accettano `null`, che li svuota. Negozio e sezione di un altro utente → 404.
- Prodotto in uscita: i campi sopra più `unitPrice` (= prezzo / quantità, null se manca uno dei due), `imageUrl`, `currentStock`, `levelCheckedAt`, date. Niente più `options`, `tagIds`, `description`.
- Elenco in ordine di nome, poi marca, poi id.
- Spariscono le route delle opzioni; i movimenti perdono `optionId`. «Metti in dispensa» crea le voci nuove senza unità.

## Pagina

- In alto «Nuovo prodotto», «Negozi», «Sezioni»; poi «Da controllare» com'è.
- Una scheda (Card) per sezione, in ordine alfabetico; le sezioni create e vuote ci sono, con «Nessun prodotto in questa sezione.»; «Senza sezione» in fondo, solo se ha prodotti (è un gruppo di dati, non un controllo).
- Dentro, in ordine: nome, poi ⭐ prima di 💸 prima di nessuna, poi marca, poi quantità. Così Svelto e Dexal «Detergente piatti» stanno vicini, come nel foglio.
- Da `lg` una tabella (Table di shadcn): **Foto** (miniatura col segnaposto) · **Prodotto** (marca e nome, «ti serve!», sotto l'Extra in piccolo) · **Qualità** (⭐ o 💸, a parole per i lettori di schermo: «Qualità», «Risparmio») · **Confezione** («3 Litro») · **Prezzo** («2,97 €», sotto «0,99 €/Litro» e, se è il più basso, «più conveniente») · **Negozio** · **Scorta** (a pezzi −1 / numero / +1; a occhio un menu Finito/Poco/Medio/Tanto) · menu **⋯** «Azioni per …» con «Carico…» (solo a pezzi), «Modifica», «Elimina».
- Sotto `lg` righe compatte con le stesse cose: foto, titolo, «⭐ · 3 Litro · Risparmio Casa», «2,97 € · 0,99 €/Litro», scorta e ⋯. Nel DOM c'è una sola delle due (`useWide('lg')`).
- «più conveniente»: il prezzo unitario più basso tra almeno due prodotti con prezzo, lo stesso nome (senza maiuscole né accenti) e la stessa unità.
- Prezzi in italiano con 2 decimali (3 sotto 0,10 €).
- «Elimina» chiede conferma (AlertDialog, «Eliminare «X»?», «Spariscono anche la scorta e la foto.», «No» / «Sì, elimina»), come preset e categorie.

## Finestre

- «Nuovo prodotto» / «Modifica prodotto»: Nome, Marca, Foto, Quantità per confezione + Unità (con i suggerimenti), Prezzo (€), Negozio (menu, «Nessuno»), Qualità o risparmio («⭐ Qualità», «💸 Risparmio», «Nessuna»), Sezione (menu, «Nessuna»), Come la conti, Extra. Obbligatorio solo il nome. Quantità e prezzo si leggono con `parseNumber` («0,94», «2,97 €»); un valore sbagliato lo dice sotto il campo e Salva resta spento ma raggiungibile.
- «Sezioni» al posto di «Tag»: aggiungi, rinomina, elimina; solo il nome.
- «Carico di …»: quantità, data, negozio (di partenza quello del prodotto, se no l'ultimo usato); niente più opzione.
- «Metti in dispensa» e «Da controllare» chiamano le voci «Svelto Detergente piatti · 3 Litro».

## Import (una tantum)

- Programma Python nella scratchpad, fuori dal repo. Legge `Prodotti casa.xlsx` (foglio «Cucina»; le foto dall'ancora di ogni immagine alla sua riga), rimpicciolisce le foto come l'app (lato lungo ≤ 800 px, WebP, orientamento EXIF) e carica tutto **passando dall'API**, con gli stessi controlli dell'app.
- Righe con solo la colonna A = sezione. Spazi e a capo nei testi diventano uno spazio. Negozio «Conad (bis)» → negozio «Conad» e «bis» in Extra; i negozi che mancano si creano. Scorta > 0 → un carico. Tutti a pezzi.
- Prima: backup del DB, poi si cancellano i prodotti di adesso. Prova generale contro un'API temporanea sul DB di test.

## Lasciato al costruttore

Testi delle spiegazioni nelle finestre, larghezze delle colonne, dove sta il fuoco dopo un'eliminazione (sul pulsante «Nuovo prodotto», come dopo l'eliminazione di un preset), come si dispongono le righe compatte.
