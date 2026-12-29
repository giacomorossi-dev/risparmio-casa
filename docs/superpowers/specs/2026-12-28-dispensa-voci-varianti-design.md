# Dispensa: voci e varianti — design

Data: 2026-12-28. Il proprietario ha detto «partiamo poi aggiustiamo»: le scelte sotto sono le mie, dalla proposta che ha visto (voce madre, varianti, soglie, totali).

## Perché

Oggi ogni riga è un prodotto granulare (Svelto 3 l, Dexal 3 l). Il proprietario vuole una voce madre, «Detergente piatti», che somma le varianti: «posso avere 4 detergenti diversi ma un unico prodotto che li somma tutti». Le soglie (scarso, normale…) stanno sulla voce, in pezzi o nell'unità di misura («4 l scarso, 5 l normale»). Di solito compra quello che costa meno, ma la marca conta: con poco in più prende quella buona. Per questo ⭐/💸 resta sulla variante.

Oggi il gruppo esiste già, nascosto: stesso nome nella stessa sezione (`alternativesOf`) decide «ti serve», il totale nelle Offerte e il «più conveniente». La voce lo rende esplicito.

## Obiettivi (parte 1: la Dispensa)

- **Voce** (`dispensa_groups`): nome, sezione, come la conti (a pezzi / a occhio), livello e controllo (a occhio), soglie «poco sotto» e «tanto da», unità delle soglie («Conta in»: pezzi, litri, kg, lavaggi, capsule, rotoli, strappi).
- **Variante** = il prodotto di oggi (`dispensa_products`) con `group_id`: marca, confezione (quantità + unità), prezzo, negozio, ⭐/💸, foto, Extra, la scorta a pezzi (movimenti). Nome, sezione e modo di contare passano alla voce.
- **Totale della voce**: i pezzi sommati e, con «Conta in» un'unità, la quantità: pezzi × confezione, convertita (500 ml = 0,5 l; 250 g = 0,25 kg). Le varianti con un'unità non convertibile non contano nella quantità (contano nei pezzi).
- **Livello della voce** (a pezzi): 0 pezzi in tutto = Finito; sotto «poco sotto» = Poco; sotto «tanto da» = Medio; da lì = Tanto. Senza «poco sotto»: Poco con 1 pezzo o meno in tutto (la regola di oggi). Senza «tanto da»: sopra «poco» nessun livello, solo il totale. A occhio: il livello scelto sulla voce; le varianti dicono cosa si compra, senza scorta.
- **Ti serve** = livello Finito o Poco, sulla voce (e sulle sue varianti dove serve, come nelle Offerte).
- **Migrazione**: una voce per ogni gruppo di oggi (stesso nome senza maiuscole, stessa sezione, stesso utente), col nome del primo; a occhio se lo era uno dei prodotti (livello e controllo più alti). Dai dati veri: 58 righe → 41 voci. Unire voci («Balsamo 200ml» e «Balsamo 220ml») si fa spostando le varianti.

## Fuori (parte 2, dopo)

- Il collegamento di Volantini resta alla variante (`dispensa_links`); il prodotto del preset sulla voce, «ti serve» con l'offerta sulla voce e quanto costa in più la marca ⭐ nelle Offerte sono la parte 2.
- Statistiche, storico dei prezzi.

## Come è fatta

- **API**: `GET/POST /api/dispensa/groups`, `PATCH/DELETE /api/dispensa/groups/{id}` (eliminare una voce elimina le sue varianti; il livello in `PATCH` segna `level_checked_at`). Il prodotto (variante) ha `groupId` (obbligatorio creando, si può cambiare); in lettura porta ancora `name`, `sectionId`, `tracking`, `level`, `levelCheckedAt`, presi dalla voce, così chi legge non cambia; non si scrivono più sul prodotto. «Metti in dispensa»: «Nuova voce «X»» crea voce e variante; a occhio va a Tanto sulla voce; una voce col nome già usato si riusa (la sua prima variante, o una nuova se non ne ha).
- **Tabella**: per sezione, ogni voce è una riga (nome che apre la sua pagina, «ti serve!», il totale e il livello in parole, il menu del livello se a occhio, ⋯ con «Modifica voce», «Aggiungi una variante», «Elimina voce» che chiede conferma) e sotto le sue varianti (foto, marca che apre la pagina della variante, ⭐/💸, confezione, prezzo con «più conveniente» tra le varianti della voce con la stessa unità, negozio, −1/+1 se a pezzi, ⋯ di oggi). Una voce senza varianti lo dice, con «Aggiungi una variante». Voci per nome, varianti ⭐ prima di 💸, poi marca e confezione.
- **Pagina della voce** (`/dispensa/voce/nuova`, `/dispensa/voce/$id`): Nome, Sezione, Come la conti; a pezzi «Conta in», «Poco sotto», «Tanto da». Salva, Annulla, il ritorno alla tabella (col fuoco sul nome della voce) e la conferma prima di uscire come la pagina del prodotto. Le varianti stanno nella tabella, non qui: creata una voce si torna alla tabella, dove la voce vuota ha «Aggiungi una variante».
- **Pagina della variante** (`/dispensa/prodotto/$id`, nuova `/dispensa/nuovo?voce=<id>`): al posto di Nome, Sezione e Come la conti il menu «Voce»; il resto come oggi. Il titolo è marca + nome della voce.
- «Nuovo prodotto» in cima alla Dispensa diventa «Nuova voce». «Da controllare» guarda le voci a occhio.

## Al costruttore

- La forma delle soglie nel DB (numeric come le confezioni), i nomi delle funzioni pure, come estrarre la conferma d'uscita in un hook comune.
