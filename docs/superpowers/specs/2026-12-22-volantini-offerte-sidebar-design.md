# Offerte a due riquadri, quantità nella lista

Approvato dal proprietario il 2026-12-22 ("si, vai").

## Perché

Le Offerte mettono tutte le sezioni una sotto l'altra: con qualche prodotto nel preset la pagina diventa lunga e si scorre per cercare quello che interessa. Il proprietario vuole vedere a colpo d'occhio quante offerte ha ogni prodotto e aprire solo quello che gli interessa. Aggiungendo alla lista vuole dire subito quanti pezzi prendere, invece di scoprirlo solo chiudendo la spesa.

## Cosa (decisioni del proprietario)

- **Sempre a due riquadri.** A sinistra l'elenco: i prodotti del preset, oppure i negozi o le categorie secondo "Raggruppa per", ognuno con il numero di offerte. Al clic, a destra le sue offerte.
- **Righe compatte a destra.** Sotto l'insegna, più piccolo e più chiaro, il nome del volantino con "Apri". Sparisce la colonna Volantino.
- **Aggiungi con la quantità.** Un clic aggiunge 1. Al posto del pulsante compare un menu da 1 a 5 più "Altro…", che apre un campo per quantità maggiori, anche con la virgola (1,5). La ✕ toglie dalla lista.
- **Telefono.** L'elenco con i numeri; toccandone uno, le sue offerte al posto dell'elenco, con "← Prodotti" (o Negozi, Categorie) per tornare. Anche il tasto indietro del telefono torna all'elenco.
- **Lista della spesa.** La quantità si salva con la voce. Nello scontrino la voce mostra "2 ×" e il totale la conta. "Ho fatto la spesa" parte con quella quantità. Le voci già in lista valgono 1.

## Non obiettivi

- Niente quantità nel conteggio della linguetta "Lista della spesa": resta il numero di voci.
- Niente cambio di quantità dallo scontrino (si cambia dalle Offerte o chiudendo la spesa).
- I filtri (nome, negozi, scadenza, raggruppamento) restano come sono.

## Approcci

- **A. Elenco + dettaglio, con il gruppo scelto nell'indirizzo (`?gruppo=`).** Scelto. Una sola fonte per computer e telefono; sul telefono aprire un gruppo è un passo della cronologia, quindi il tasto indietro torna all'elenco da solo; ricaricando resta il gruppo scelto.
- **B. Gruppo scelto nello stato del componente, sul telefono un Drawer a tutta altezza.** Scartato: il tasto indietro andrebbe intercettato a mano e il Drawer copre le schede.
- **C. Quantità solo nel browser (localStorage).** Scartato: la lista sta nel DB e si condivide tra schede; la quantità deve seguirla, anche negli acquisti.

## Vincoli

- Quantità: più di zero, al più `MAX_QUANTITY` (10.000), letta con `parseQuantity` (accetta la virgola). Un valore non valido non si salva.
- La colonna nuova `quantity` di `volantini_shopping_items` ha 1 di partenza: le righe vecchie valgono 1. Nell'API la quantità si può omettere (vale 1) e torna sempre.
- Il totale dello scontrino arrotonda come gli acquisti (`lineCents`).
- Il DB di sviluppo ha dati veri: copia prima della migrazione.

## Scelte mie (correggibili)

- I due riquadri dal computer largo (`lg`, 1024 px): sotto, anche a `md`, elenco e dettaglio uno alla volta come sul telefono (il dettaglio resta una tabella da `md`).
- Il numero accanto a ogni gruppo conta le offerte (le righe), non i prodotti diversi.
- Sul computer, senza un gruppo scelto (o se quello scelto sparisce per un filtro) si vede il primo. Sul telefono senza gruppo si vede l'elenco.
- Sul computer scegliere un gruppo sostituisce l'indirizzo (il tasto indietro non ripercorre i clic); sul telefono lo aggiunge.
- "← Prodotti" torna indietro nella cronologia se il gruppo l'aveva aperto la pagina stessa, altrimenti (link o ricarica) toglie il gruppo dall'indirizzo.
- Il titolo che apre e chiude la sezione sparisce (c'è l'elenco). Oltre 10 prodotti resta "Mostra altri".
- L'ordinamento resta nelle intestazioni della tabella; sul telefono il menu "Ordina per" sta in cima al dettaglio.
- "Altro…" apre il campo con la quantità attuale; Invio o uscire dal campo salva, Esc lo rimette com'era; tornando a un numero intero da 1 a 5 ricompare il menu.
