// Qualche riga per ogni utilità: cosa calcola, un esempio coi numeri, come leggere il
// risultato. Sta qui e non nel catalogo, che resta leggero (lo carica anche la pagina
// Utilità): la leggono solo la pagina di un'utilità e la finestra Utilità.
// Gli esempi sono fatti con le funzioni vere di `lib/calc`.

export const ABOUT: Record<string, string[]> = {
  // --- Conversioni e calcoli ---
  calcolatrice: [
    'Scrivi il conto come lo diresti, per esempio «2x1,29 + 3,50». Va bene la virgola; per moltiplicare e dividere puoi usare x, *, ×, /, : o ÷, e le parentesi.',
    'Le percentuali funzionano come alla cassa. Esempio: «50 - 20%» toglie il 20% di 50 e fa 40, «50 × 20%» fa 10.',
    'Invio mette il conto in «Conti fatti» e lascia il risultato nel campo, così puoi continuare (per esempio «+ 2»). Tocca un conto fatto per riprenderne il risultato.',
  ],
  'convertitore-unita': [
    'Scegli cosa misuri (volume, peso, lunghezza, temperatura, area o energia), scrivi il valore e scegli da quale unità a quale.',
    'Ci sono anche le misure di cucina: cucchiaini (5 ml), cucchiai (15 ml), bicchieri (200 ml), tazze (250 ml) e cup americane (240 ml). Esempio: 1 litro sono 1000 ml, cioè 5 bicchieri.',
  ],
  percentuali: [
    'Tre conti in uno, da scegliere in «Calcolo»: la percentuale di un valore, quanto è una parte sul totale, o di quanto è cambiato un valore.',
    'Esempio: il 20% di 50 è 10; 15 su 60 è il 25%; da 80 a 100 è un aumento del 25%.',
    'Per il prezzo dopo uno sconto c’è «Sconto», per lo sconto di un volantino «Che sconto è?».',
  ],
  'regola-del-tre': [
    'Quando due cose crescono insieme: se A corrisponde a B, quanto corrisponde a C? Il risultato è B × C ÷ A.',
    'Esempio: la ricetta vuole 3 uova per 250 g di farina e tu ne hai 400 g. Con A 250, B 3 e C 400 il risultato è 4,8: ti servono quasi 5 uova.',
  ],

  // --- Cucina ---
  'volume-peso': [
    'Trasforma millilitri in grammi, o il contrario, per un ingrediente: ognuno ha il suo peso, e un bicchiere di farina pesa molto meno di uno d’acqua.',
    'Esempio: 250 ml di farina 00 sono circa 132 g, mentre 250 ml d’acqua sono 250 g.',
    'È una stima: dipende da quanto è pressato l’ingrediente.',
  ],
  forno: [
    'Il forno ventilato cuoce di più a parità di gradi: passando dallo statico al ventilato si tolgono circa 20 °C, tornando indietro si aggiungono.',
    'Esempio: 180 °C statico sono 160 °C ventilato. Sotto trovi anche il gas mark delle ricette inglesi: 180 °C è il 4.',
    'Ogni forno è diverso: controlla la cottura nei primi minuti.',
  ],
  lievito: [
    'Il lievito di birra secco è circa tre volte più concentrato del fresco: dal fresco al secco si divide per 3, dal secco al fresco si moltiplica per 3.',
    'Esempio: un cubetto di fresco da 25 g equivale a circa 8 g di secco; una bustina di secco da 7 g a 21 g di fresco.',
  ],
  'riscala-ricetta': [
    'Scrivi per quante porzioni è la ricetta e per quante ti serve: il fattore dice per quanto moltiplicare ogni ingrediente.',
    'Esempio: da 4 a 6 porzioni il fattore è × 1,5, e 300 g di farina diventano 450 g. In «Quantità ingrediente» puoi scrivere un ingrediente alla volta.',
  ],
  'adatta-stampo': [
    'Cambiando la tortiera conta la superficie, non il diametro: una teglia di poco più larga vuole parecchio più impasto.',
    'Esempio: da 20 a 24 cm il fattore è × 1,44, quindi 200 g di farina diventano 288 g.',
    'Vale per gli stampi tondi; anche il tempo di cottura può cambiare.',
  ],
  'quanto-cucinare': [
    'Le dosi medie a persona per un pasto: pasta 80 g, riso 70 g, carne 150 g, pesce 200 g, verdura 200 g, patate 250 g, pane 50 g.',
    'Esempio: la pasta per 4 persone fa 320 g. Per chi ha molto appetito aggiungi un po’.',
  ],
  impasto: [
    'Per pane e pizza le dosi si danno in percentuale sul peso della farina: acqua, sale e lievito si ricavano da lì.',
    'Esempio: 500 g di farina con il 65% di acqua, il 2% di sale e l’1% di lievito vogliono 325 g di acqua, 10 g di sale e 5 g di lievito.',
    'Più acqua dà un impasto più morbido e leggero, ma più difficile da lavorare.',
  ],

  // --- Risparmio ---
  'confronta-prezzi': [
    'Per capire quale formato conviene davvero: scrivi prezzo e quantità di ogni prodotto, anche con l’unità («500 ml», «4x125 g», «30 lavaggi»), e vedi il prezzo al kg, al litro, al pezzo o per uso.',
    'Esempio: latte da 1 l a 1,29 € e da 500 ml a 0,75 €. Il primo costa 1,29 € al litro, il secondo 1,50 €, cioè il 16% in più.',
    'I detersivi si confrontano al lavaggio, anche quelli in capsule: un concentrato da 750 ml per 44 lavaggi batte spesso un flacone da 1,5 l per 24. Il caffè in capsule si confronta alla capsula.',
    'La carta igienica conviene confrontarla allo strappo: rotoli per strappi a rotolo, perché 12 rotoli possono essere 1.800 strappi o 3.000.',
    'Il formato grande conviene quasi sempre, ma non sempre: guarda il prezzo per unità, non la confezione. Puoi confrontare fino a 6 prodotti, con unità dello stesso tipo.',
  ],
  'che-sconto': [
    'Sui volantini c’è spesso il prezzo di prima, barrato, e quello di ora: scrivili e vedi lo sconto vero in percentuale e quanto risparmi.',
    'Esempio: da 2,49 € a 1,79 € lo sconto è del 28,1% e risparmi 0,70 €. Se il prezzo di ora è più alto, lo dice: è un aumento.',
  ],
  'buono-spesa': [
    'Per le offerte «un buono da X € ogni Y € di spesa»: scrivi la spesa minima, il valore del buono e quanto hai già nel carrello.',
    'Esempio: buono da 5 € ogni 30 €, con 25,50 € nel carrello. Ti mancano 4,50 €, e il buono vale uno sconto reale del 16,7%.',
    'Più spendi oltre la soglia, più lo sconto reale scende: conviene arrivarci con cose che compreresti comunque.',
  ],
  sconto: [
    'Scrivi il prezzo pieno e la percentuale di sconto: vedi il prezzo finale e quanto risparmi.',
    'Esempio: 100 € scontati del 30% fanno 70 €, e risparmi 30 €.',
    'Se invece hai il prezzo di prima e quello di ora, usa «Che sconto è?».',
  ],
  'offerta-3x2': [
    'Per le offerte «prendi N, paghi M»: scrivi il prezzo di un pezzo e vedi quanto costa davvero ogni pezzo.',
    'Esempio: a 1,50 € al pezzo, con il 3×2 ogni pezzo costa 1,00 €. Vale anche per 4×3, 2×1 e simili.',
    'Conviene solo se usi tutti i pezzi prima che scadano.',
  ],
  iva: [
    'Aggiungi l’IVA a un importo che non la comprende (imponibile), o toglila da un prezzo che la comprende (scorporo). Le aliquote sono quelle italiane: 22, 10, 5 e 4%.',
    'Esempio: 100 € più il 22% fanno 122 €, di cui 22 € di IVA; da 122 € si torna a 100 € di imponibile.',
  ],
  'costo-nel-tempo': [
    'Una piccola spesa che si ripete pesa più di quanto sembri: scrivi quanto spendi e ogni quanto, e vedi il totale al mese e all’anno.',
    'Esempio: un caffè al bar da 1,20 € al giorno fa 36,50 € al mese e 438 € all’anno.',
  ],
  'fatto-in-casa': [
    'Confronta una porzione fatta in casa con il prodotto pronto: scrivi quanto costano gli ingredienti, quante porzioni ne escono e il prezzo del pronto a porzione.',
    'Esempio: ingredienti per 6 € che fanno 8 porzioni costano 0,75 € a porzione; se il pronto costa 2,50 € a porzione, risparmi 1,75 € ogni volta.',
  ],
  'dividi-conto': [
    'Dividi una spesa in parti uguali, per la spesa comune o la cena fuori.',
    'Esempio: 87 € in 3 persone fanno 29 € a testa.',
  ],
  'cambio-elettrodomestico': [
    'Conviene cambiare il vecchio frigorifero o la lavatrice? Confronta la corrente che consuma il vecchio negli anni con il prezzo del nuovo più la sua corrente. I kWh all’anno sono sull’etichetta energetica.',
    'Esempio: vecchio da 400 kWh all’anno; nuovo da 600 € e 150 kWh all’anno; 0,25 €/kWh per 10 anni. Il vecchio costa 1000 €, il nuovo 975 €: risparmi 25 €, conviene di poco.',
    'È una stima: non conta guasti, riparazioni né il prezzo dell’energia che cambia.',
  ],

  // --- Casa e bollette ---
  'costo-elettrodomestico': [
    'Quanto costa in bolletta un apparecchio: scrivi la potenza in watt (sull’etichetta), quante ore al giorno lo usi e il prezzo dell’energia, che trovi in bolletta.',
    'Esempio: un forno da 2000 W acceso un’ora al giorno, a 0,25 €/kWh, costa 0,50 € al giorno: circa 15,21 € al mese e 182,50 € all’anno.',
    'Molti apparecchi non vanno sempre alla potenza massima, quindi il costo vero è spesso più basso.',
  ],
  gas: [
    'La bolletta del gas conta i metri cubi (m³ o Smc), mentre le offerte parlano spesso di kWh: qui passi dagli uni agli altri, con 1 m³ pari a circa 10,69 kWh.',
    'Esempio: 100 m³ sono circa 1069 kWh; a 0,10 €/kWh costano circa 106,90 €. Il prezzo al kWh è facoltativo.',
  ],
  rubinetto: [
    'Conta le gocce in un minuto e scrivi il prezzo dell’acqua al metro cubo, che trovi in bolletta: vedi quanti litri e quanti euro si perdono in un anno.',
    'Esempio: 10 gocce al minuto sono circa 263 litri all’anno, che a 1,50 €/m³ costano circa 0,39 €. Poca spesa, ma un rubinetto che perde di più, o l’acqua calda, costa molto di più.',
  ],
  'btu-condizionatore': [
    'La potenza di un condizionatore si misura in BTU: qui trovi quella consigliata per la superficie della stanza, circa 340 BTU al metro quadro.',
    'Esempio: una stanza da 20 m² vuole circa 6800 BTU, quindi un modello da 9000 (i più comuni sono da 7000, 9000 e 12000).',
    'Stanze molto al sole, all’ultimo piano o con soffitti alti ne vogliono di più.',
  ],
  'costo-tragitto': [
    'Quanto costa il carburante per un viaggio: scrivi i km, il consumo dell’auto in litri ogni 100 km e il prezzo al litro.',
    'Esempio: 300 km con un’auto da 6 l/100 km, a 1,80 € al litro, costano 32,40 €. Per andata e ritorno raddoppia i km.',
  ],
  vernice: [
    'Quanta pittura comprare: scrivi i metri quadri delle pareti (il giro della stanza per l’altezza), quante mani dai e quanto misurano porte e finestre da togliere.',
    'Esempio: 40 m² di pareti, 2 mani e 4 m² di porte e finestre vogliono 7,2 litri, con una resa di 10 m² al litro.',
    'La resa vera è scritta sul barattolo: pareti ruvide o colori scuri ne vogliono di più.',
  ],
  piastrelle: [
    'Quante piastrelle, o doghe di parquet, servono: scrivi la superficie, quanto copre una piastrella in m² e lo sfrido, cioè i pezzi che si tagliano o si rompono.',
    'Esempio: 20 m² con piastrelle 60×60 (0,36 m²) e il 10% di sfrido fanno 62 pezzi, cioè 16 scatole da 4.',
    'Una piastrella da 30×60 cm copre 0,3 × 0,6 = 0,18 m².',
  ],
  'area-volume-stanza': [
    'Larghezza e lunghezza danno l’area del pavimento; con l’altezza anche il volume della stanza.',
    'Esempio: una stanza di 4 × 5 m alta 2,70 m fa 20 m² e 54 m³. L’area serve per piastrelle e condizionatore, il volume per il riscaldamento.',
  ],
};
