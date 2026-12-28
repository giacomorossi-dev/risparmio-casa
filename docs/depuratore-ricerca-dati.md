# Depuratore d'acqua: che dati ci sono (ricerca del 28/12/2026)

Per la sotto-app «Depuratore»: aiutare chi la usa a capire se un depuratore d'acqua gli conviene, compilando qualche campo come per un preventivo. Per ora c'è solo la pagina; questi sono i dati per rendere il calcolo più furbo dopo. Più avanti, forse, partnership con aziende come Culligan.

## 1. Qualità dell'acqua del rubinetto per comune

- **Nessun dataset nazionale né API per comune.** Il primo rapporto ISS (2024, dati 2020–22) dà solo la conformità per regione: 99,1% sui parametri di salute, 98,4% sugli indicatori. https://www.iss.it/documents/d/guest/rapporto-nazionale-acqua-potabile-pdf
- **AnTeA**, l'anagrafe dell'ISS prevista dall'art. 19 del D.Lgs. 18/2023, dovrebbe mostrare ai cittadini i dati della loro zona («consultabile dal 2026»), ma a fine 2026 non c'è un portale pubblico. https://www.certifico.com/ambiente/news-ambiente/istituzione-del-censia-e-di-antea
- **Ogni gestore deve già pubblicare i dati online** (Direttiva 2020/2184, allegato IV, recepita dall'art. 18 del D.Lgs. 18/2023): analisi di non più di un anno, durezza e minerali, la tariffa al m³ per i gestori grandi. https://www.legislation.gov.uk/eudr/2020/2184/annex/IV
  I dati quindi esistono per ogni comune, ma sparsi su decine di siti, in formati diversi:
  - **MM Milano** (open data del Comune): CSV/JSON, CC BY 4.0, mensile, 4 zone, 18 parametri, durezza 26–35 °f (limiti indicati 15–50 °f), niente PFAS. https://dati.comune.milano.it/dataset/ds2970_analisi-dell-acqua-2026
  - **Hera**: 19 parametri per comune, ogni 6 mesi, sul sito e nell'app Acquologo. https://eng.gruppohera.it/group_eng/sustainability/thematic-reports/in-good-waters
  - **Gruppo CAP**: una pagina per comune. https://www.gruppocap.it/en/what-we-do/safe-water/water-label
  - **Acea ATO2**: un PDF per zona. https://www.aceaato2.a-acqua.it/content/dam/acea-ato2/pdf/it/mappe-qualita/roma_e_fiumicino_zona_9_ostia_e_acilia.pdf
  - **Veritas**: un PDF per comune ogni 6 mesi.
  - **ARPA Campania**: un CSV da 100 MB (CC BY 4.0), senza descrizione, del 2020 circa. https://dati.arpacampania.it/en/dataset/monitoraggio-acque-consumo-umano
- **ISTAT 2025**: il 29,9% delle famiglie non si fida dell'acqua del rubinetto, dal 19,6% del Nord-Est al 56,2% delle Isole (Sicilia 57,6%, Sardegna 52,1%); tabelle per regione. https://www.istat.it/storage/rapporti-tematici/sdgs/2026/Goal6-2026.pdf
- **PFAS**: Greenpeace, 260 campioni in 235 comuni (autunno 2024): il 79% con almeno un PFAS. Quasi sempre un campione per comune, ed è una campagna. https://www.greenpeace.org/italy/rapporto/26152/la-prima-mappa-della-contaminazione-da-pfas-in-italia/
- **Culligan «Analisi acqua»** (marketing): pagine per città che riprendono i dati dei gestori con dei giudizi, ad esempio «Cattivo» sui nitrati di Milano anche se sono nei limiti. https://www.culligan.it/analisi-acqua-comuni/

## 2. Numeri per il calcolo «conviene?»

- **Acqua in bottiglia bevuta per persona**: circa 273 l/anno nel 2025 (stima della stampa di settore, Beverfood), la più alta d'Europa. https://www.beverfood.com/acque-minerali-italia-consumi-2025-primato/
- **Prezzo dell'acqua in bottiglia**: 0,26 €/l in media; la confezione da 6 costa 2,40 €, da 1,88 € a Bari a 3,08 € a Roma (Consumers' Forum su dati dell'Osservatorio prezzi del Mimit, 18 città, novembre 2025). https://tg24.sky.it/economia/2025/11/08/acqua-minerale-spesa-italia
- **Prezzo dell'acqua del rubinetto** (ARERA 2025): 388 €/anno per 3 persone e 150 m³, cioè **2,59 €/m³** (circa 0,0026 €/l); Nord-Ovest 299 €, Centro 479 €. https://www.arera.it/fileadmin/allegati/com_stampa/26/Comunicato_stampa_ARERA__I_numeri_della_Relazione_Annuale_2025.pdf
- **Case dell'acqua**: circa 0,05 €/l (articolo di stampa, non verificato).
- **Calcare**: nessuna cifra ufficiale italiana. Lo studio più citato (Battelle/WQRF 2009) è **pagato dall'industria del trattamento acqua**: scaldabagni a gas meno efficienti con acqua dura. https://wqa.org/resources/softened-water-benefits-studies/
- **Da non usare**: «il 76% degli italiani è preoccupato per l'acqua» (Ipsos Doxa, ottobre 2025) è un sondaggio **commissionato da Culligan**.

## 3. Quanto costano i depuratori in Italia

- **Altroconsumo, febbraio 2026, 12 impianti installati**: in media **2.340 €**, da 455 € a 4.300 €. Culligan: 1.400 € il filtro composito, 2.400–2.900 € l'osmosi inversa; Waterdrop G3 512 € in promozione (811 € di listino), da installare da soli; Grohe Blue 1.000–2.400 €. Due impianti avevano Pseudomonas per la manutenzione fatta male. https://www.altroconsumo.it/alimentazione/acqua/news/indagine-filtri-acqua
- **Altroconsumo, guida aprile 2025**: filtro sul rubinetto 80–200 € (cartuccia da cambiare ogni 3 mesi circa); impianti fino a 3.000 €; addolcitore a resine 375–400 € più 200–500 € di installazione; dosatori di polifosfati da 30 €; l'osmosi inversa scarta **1–2 litri per ogni litro prodotto**. https://www.altroconsumo.it/alimentazione/acqua/news/inchiesta-depuratori
- **Scarto dell'osmosi inversa (US EPA WaterSense, 2024)**: un impianto tipico ne scarta 5 o più per litro, uno certificato al più 2,3. https://www.epa.gov/watersense/point-use-reverse-osmosis-systems
- **Noleggio**: nessun listino ufficiale. Una recensione non datata dà Culligan Intense a 9,90 €/mese il primo anno, poi 19,90 €/mese, minimo 2 anni, 89,90 € a filtro. https://www.smartworld.it/recensioni/culligan-intense
- **Costo annuo dei filtri**: nessuna fonte indipendente (i blog dicono 50–150 €/anno).
- **Bonus acqua potabile**: credito d'imposta del 50%, al più 500 € (su 1.000 € di spesa per casa), per le spese 2021–2023. **Non rinnovato dal 2024.** https://www.confcommercio.it/notizie/bonus-acqua-potabile

## 4. Calcolatori che esistono già

- **Profine (su Ecoseven)**: chiede solo quante persone siete e dà la spesa annua in bottiglie, la plastica e la CO₂. https://www.ecoseven.net/ambiente/acqua/acqua-in-bottiglia-ma-quanto-ci-costi/
- **Skuola.net**: 2 litri a persona al giorno; una famiglia di 3 risparmia 652–1.090 €/anno bevendo l'acqua del rubinetto.
- **Culligan**: nessun calcolatore, solo le pagine per città e il modulo per il preventivo; dice «876 €/anno risparmiati rispetto alle bottiglie» (marketing).
- **Un calcolatore neutrale a più campi, tipo preventivo, non c'è.**

## Cosa usare in una prima versione

- Si possono usare subito, ognuno con fonte e anno: la tariffa ARERA (nazionale e per area); per l'acqua in bottiglia 0,26 €/l e 273 l a persona come valori di partenza modificabili, 0,05 €/l per le case dell'acqua; le fasce di prezzo per tipo di Altroconsumo e lo scarto dell'osmosi; la sfiducia ISTAT per regione, come contesto; la durezza scritta da chi usa l'app (dalla bolletta o dal sito del gestore) confrontata con 15–50 °f; il bonus segnato come non attivo.
- Serve lavoro a mano o non c'è: la qualità per comune in tutta Italia (meglio chiederla e dare il link al gestore); i prezzi del noleggio e della manutenzione (servono preventivi o un partner); una cifra credibile sull'energia persa per il calcare; i PFAS per comune.
