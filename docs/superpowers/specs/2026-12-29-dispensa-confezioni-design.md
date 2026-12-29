# Dispensa: la marca è un pezzo, le confezioni stanno dentro

Data: 2026-12-29 · approvato dal proprietario in conversazione («si, procedi col negozio sulla confezione»).

## Perché

La stessa bottiglia d'acqua si compra singola, a pacchi da 6 o da 12. Con una marca per
confezione le bottiglie, identiche, finivano su più righe e la scorta si spezzava; con
«pezzi per confezione» sulla marca (provato poco prima, migrazione 0023) un pacco e la
singola restavano comunque due marche. Il proprietario: «il prodotto dovrebbe sempre essere
l'unità singola, poi si compone di più varianti per multipacchi… l'importante è non mischiare
una bottiglia da 1 l con una da 500 ml… quando faccio carico posso scegliere se un'unità
singola o un particolare multipacco».

## Cosa

- **Marca = un pezzo**: marca, nome, quantità + unità di un pezzo (1 Litro), foto, ⭐/💸,
  Extra, scorta in pezzi. La quantità sta qui: 1 l e 500 ml sono per forza due marche.
- **Confezioni** dentro la marca (`dispensa_packs`): pezzi (1–999), prezzo, negozio. Almeno
  una. Il nome si ricava dai pezzi: «Singola», «Pacco da 6».
- **Negozio sulla confezione** (scelta del proprietario): il pacco da 12 si prende spesso
  altrove.
- **−1/+1** spostano un pezzo; **«Carico…»** chiede confezione e quante («= 12 pezzi»), il
  negozio parte da quello della confezione; **«Metti in dispensa»** ha una voce per
  confezione e il collegamento ricorda la confezione (`dispensa_links.pack_id`).
- **Prezzi**: per confezione, con prezzo al pezzo e per unità; «più conveniente» va sulla
  confezione che costa meno per unità tra tutte quelle delle marche del prodotto.

## Strade considerate

1. *Pezzi per confezione sulla marca* (già fatto, 0023): semplice, ma una marca per pacco e
   la scorta divisa. Scartata.
2. *Confezioni dentro la marca* (scelta): una scorta per pezzo, prezzi e negozi per pacco.
3. *Confezioni come righe del prodotto, la marca solo un'etichetta*: perde la foto, ⭐/💸 e
   la scorta per marca, che il proprietario usa. Scartata.

## Decisioni mie (da controllare)

- L'API salva le confezioni insieme alla marca (`packs` in `POST`/`PATCH`, tutte: con l'id
  restano, le altre si creano, quelle che mancano spariscono), non con route a parte: la
  pagina della marca salva tutto con un clic.
- Due confezioni con gli stessi pezzi vanno bene (stesso pacco in due negozi).
- Migrazione 0024: ogni marca riceve una confezione col prezzo, il negozio e i pezzi che
  aveva; la quantità di una marca con più pezzi si divide per i pezzi. Svelto e Felce Azzurra,
  che avevano il pacco scritto nel nome o in Extra, li sistema il proprietario.
- Un prodotto nuovo da «Metti in dispensa» nasce con la sua singola; il collegamento senza
  confezione vale un pezzo.
