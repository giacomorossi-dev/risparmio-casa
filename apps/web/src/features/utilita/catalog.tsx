import {
  ArrowLeftRight,
  BadgePercent,
  CakeSlice,
  Calculator,
  CalendarClock,
  ChefHat,
  CircleDot,
  Divide,
  Droplets,
  Flame,
  Fuel,
  LayoutGrid,
  type LucideIcon,
  PaintRoller,
  Percent,
  PiggyBank,
  Receipt,
  Ruler,
  Scale,
  Snowflake,
  Tags,
  Ticket,
  Users,
  WashingMachine,
  Weight,
  Wheat,
  Zap,
} from 'lucide-react';

// Catalogo "leggero" delle utility: solo metadati (niente import dei widget), così
// la landing e il loader/head di /utilita/$slug restano fuori dai chunk pesanti
// dei tool. I componenti interattivi si caricano lazy (vedi lazy.tsx).
export type ToolSection = 'conversioni' | 'cucina' | 'risparmio' | 'casa';

export type Tool = {
  slug: string;
  name: string;
  /** Descrizione "parlante" mostrata nella card della landing. */
  description: string;
  keywords: string[];
  icon: LucideIcon;
  section: ToolSection;
  /** Tool basato su valori medi/euristiche → mostra un avviso "stima". */
  estimate?: boolean;
};

export const SECTIONS: { id: ToolSection; label: string }[] = [
  { id: 'conversioni', label: 'Conversioni e calcoli' },
  { id: 'cucina', label: 'Cucina' },
  { id: 'risparmio', label: 'Risparmio' },
  { id: 'casa', label: 'Casa e bollette' },
];

export const TOOLS: Tool[] = [
  // --- Conversioni ---
  {
    slug: 'calcolatrice',
    name: 'Calcolatrice',
    description:
      'Fai un conto al volo con la virgola, anche con le percentuali da cassa: «50 - 20%» fa 40.',
    keywords: ['calcolatrice', 'conto', 'somma', 'totale', 'calcolo', 'operazioni', 'percentuale'],
    icon: Calculator,
    section: 'conversioni',
  },
  {
    slug: 'convertitore-unita',
    name: 'Convertitore unità',
    description:
      'Converti al volo litri, grammi, gradi, pollici e le misure da cucina (bicchieri, cucchiai, cup).',
    keywords: [
      'conversione',
      'unità',
      'misura',
      'litri',
      'grammi',
      'temperatura',
      'pollici',
      'ml',
      'kg',
    ],
    icon: ArrowLeftRight,
    section: 'conversioni',
  },
  {
    slug: 'percentuali',
    name: 'Percentuali',
    description: 'La percentuale di un valore, quanto pesa una parte sul totale o una variazione.',
    keywords: ['percentuale', 'percento', 'variazione', 'aumento', '%'],
    icon: Percent,
    section: 'conversioni',
  },
  {
    slug: 'regola-del-tre',
    name: 'Regola del tre',
    description: 'Trova il quarto valore di una proporzione: A sta a B come C sta a ?.',
    keywords: ['proporzione', 'regola del tre', 'rapporto'],
    icon: Divide,
    section: 'conversioni',
  },
  // --- Cucina ---
  {
    slug: 'volume-peso',
    name: 'Volume ↔ peso',
    description: 'Trasforma bicchieri e cucchiai in grammi (e viceversa) per ogni ingrediente.',
    keywords: ['grammi', 'ml', 'bicchiere', 'cucchiaio', 'farina', 'densità', 'ricetta'],
    icon: Scale,
    section: 'cucina',
    estimate: true,
  },
  {
    slug: 'forno',
    name: 'Forno',
    description: 'Converti la temperatura tra forno statico e ventilato e leggi il gas mark.',
    keywords: ['forno', 'statico', 'ventilato', 'gas mark', 'temperatura', 'gradi'],
    icon: Flame,
    section: 'cucina',
    estimate: true,
  },
  {
    slug: 'lievito',
    name: 'Lievito',
    description: 'Converti il lievito di birra tra fresco e secco senza sbagliare le dosi.',
    keywords: ['lievito', 'fresco', 'secco', 'birra', 'dosi'],
    icon: ChefHat,
    section: 'cucina',
    estimate: true,
  },
  {
    slug: 'riscala-ricetta',
    name: 'Riscala ricetta',
    description: 'Adatta le dosi di una ricetta al numero di porzioni che ti servono.',
    keywords: ['porzioni', 'dosi', 'ricetta', 'persone'],
    icon: Users,
    section: 'cucina',
  },
  {
    slug: 'adatta-stampo',
    name: 'Adatta lo stampo',
    description: 'Ricalcola le dosi di una torta quando cambi il diametro della teglia.',
    keywords: ['stampo', 'teglia', 'torta', 'diametro', 'dosi'],
    icon: CircleDot,
    section: 'cucina',
  },
  {
    slug: 'quanto-cucinare',
    name: 'Quanto cucinare',
    description: 'Quanti grammi di pasta, riso o carne preparare per i tuoi ospiti.',
    keywords: ['porzioni', 'persone', 'pasta', 'riso', 'grammi', 'ospiti'],
    icon: CakeSlice,
    section: 'cucina',
    estimate: true,
  },
  {
    slug: 'impasto',
    name: "Impasto (baker's %)",
    description: 'Bilancia acqua, sale e lievito in percentuale sul peso della farina.',
    keywords: ['impasto', 'pane', 'pizza', 'idratazione', 'baker', 'farina'],
    icon: Wheat,
    section: 'cucina',
    estimate: true,
  },
  // --- Risparmio ---
  {
    slug: 'confronta-prezzi',
    name: 'Quale conviene?',
    description:
      'Quale formato conviene davvero: prezzo al kg, al litro, al pezzo o per uso (al lavaggio, alla capsula, al rotolo), anche a confezioni (4x125 g).',
    keywords: [
      'quale conviene',
      'confronta',
      'lavaggio',
      'capsula',
      'rotolo',
      'strappo',
      'detersivo',
      'prezzo al kg',
      'prezzo al litro',
      'al pezzo',
      'formato',
      'confezione',
      'conviene',
      'unitario',
    ],
    icon: Weight,
    section: 'risparmio',
  },
  {
    slug: 'che-sconto',
    name: 'Che sconto è?',
    description:
      'Dal prezzo di prima a quello di ora: lo sconto vero in percentuale e quanto risparmi.',
    keywords: ['sconto', 'percentuale', 'prezzo barrato', 'offerta', 'volantino', 'risparmio'],
    icon: BadgePercent,
    section: 'risparmio',
  },
  {
    slug: 'buono-spesa',
    name: 'Buono spesa',
    description:
      '«5 € ogni 30 € di spesa»: quanto ti manca per il buono e quanto vale davvero in percentuale.',
    keywords: ['buono', 'soglia', 'spesa minima', 'coupon', 'cashback', 'punti', 'sconto'],
    icon: Ticket,
    section: 'risparmio',
  },
  {
    slug: 'sconto',
    name: 'Sconto',
    description: 'Calcola il prezzo finale dopo uno sconto e quanto risparmi.',
    keywords: ['sconto', 'prezzo', 'saldi', 'percentuale', 'offerta'],
    icon: Tags,
    section: 'risparmio',
  },
  {
    slug: 'offerta-3x2',
    name: 'Offerta 3×2 & simili',
    description: "Il prezzo reale a pezzo delle offerte tipo 3×2 o 'prendi N paghi M'.",
    keywords: ['3x2', 'offerta', 'prezzo', 'pezzo', 'promozione'],
    icon: Percent,
    section: 'risparmio',
  },
  {
    slug: 'iva',
    name: 'IVA',
    description: "Aggiungi o scorpora l'IVA con le aliquote italiane (22, 10, 5, 4%).",
    keywords: ['iva', 'imponibile', 'lordo', 'aliquota', 'scorporo', 'fattura'],
    icon: Receipt,
    section: 'risparmio',
  },
  {
    slug: 'costo-nel-tempo',
    name: 'Costo nel tempo',
    description: "Quanto pesa davvero un'abitudine (caffè, abbonamenti) al mese e all'anno.",
    keywords: ['abbonamento', 'caffè', 'costo', 'mensile', 'annuo', 'abitudine'],
    icon: CalendarClock,
    section: 'risparmio',
  },
  {
    slug: 'fatto-in-casa',
    name: 'Fatto in casa vs comprato',
    description: 'Confronta il costo a porzione di ciò che prepari con il prodotto pronto.',
    keywords: ['fatto in casa', 'risparmio', 'porzione', 'costo'],
    icon: PiggyBank,
    section: 'risparmio',
  },
  {
    slug: 'dividi-conto',
    name: 'Dividi il conto',
    description: 'Dividi una spesa tra più persone e scopri la quota a testa.',
    keywords: ['conto', 'dividi', 'spesa', 'persone', 'cena'],
    icon: Users,
    section: 'risparmio',
  },
  {
    slug: 'cambio-elettrodomestico',
    name: 'Cambio elettrodomestico',
    description: 'Capisci se conviene sostituire un elettrodomestico con uno più efficiente.',
    keywords: ['elettrodomestico', 'classe energetica', 'ammortamento', 'consumo', 'frigo'],
    icon: WashingMachine,
    section: 'risparmio',
    estimate: true,
  },
  // --- Casa e bollette ---
  {
    slug: 'costo-elettrodomestico',
    name: 'Costo elettrodomestico',
    description: "Quanto ti costa in bolletta un apparecchio in base a watt e ore d'uso.",
    keywords: ['bolletta', 'energia', 'kwh', 'watt', 'consumo', 'elettrodomestico'],
    icon: Zap,
    section: 'casa',
    estimate: true,
  },
  {
    slug: 'gas',
    name: 'Gas m³ → kWh',
    description: 'Converti i metri cubi di gas in kWh e calcola il costo.',
    keywords: ['gas', 'm3', 'kwh', 'bolletta', 'metano', 'riscaldamento'],
    icon: Flame,
    section: 'casa',
    estimate: true,
  },
  {
    slug: 'rubinetto',
    name: 'Rubinetto che gocciola',
    description: 'Quanta acqua e quanti euro butti via in un anno con un rubinetto che perde.',
    keywords: ['acqua', 'rubinetto', 'spreco', 'perdita', 'gocce'],
    icon: Droplets,
    section: 'casa',
    estimate: true,
  },
  {
    slug: 'btu-condizionatore',
    name: 'BTU condizionatore',
    description: 'La potenza in BTU consigliata per la dimensione della stanza.',
    keywords: ['condizionatore', 'btu', 'climatizzatore', 'stanza', 'raffrescamento'],
    icon: Snowflake,
    section: 'casa',
    estimate: true,
  },
  {
    slug: 'costo-tragitto',
    name: 'Costo tragitto',
    description: 'Il costo del carburante per un viaggio in base ai km e ai consumi.',
    keywords: ['carburante', 'benzina', 'diesel', 'viaggio', 'km', 'consumo'],
    icon: Fuel,
    section: 'casa',
    estimate: true,
  },
  {
    slug: 'vernice',
    name: 'Vernice per m²',
    description: 'Stima i litri di pittura per imbiancare una stanza.',
    keywords: ['vernice', 'pittura', 'imbiancare', 'm2', 'pareti'],
    icon: PaintRoller,
    section: 'casa',
    estimate: true,
  },
  {
    slug: 'piastrelle',
    name: 'Piastrelle / parquet',
    description: 'Quante piastrelle servono per coprire una superficie, sfrido incluso.',
    keywords: ['piastrelle', 'parquet', 'pavimento', 'm2', 'sfrido', 'scatole'],
    icon: LayoutGrid,
    section: 'casa',
    estimate: true,
  },
  {
    slug: 'area-volume-stanza',
    name: 'Area e volume stanza',
    description: 'Area e volume di una stanza per vernice, clima o riscaldamento.',
    keywords: ['area', 'volume', 'stanza', 'm2', 'm3', 'metri'],
    icon: Ruler,
    section: 'casa',
  },
];

export function getTool(slug: string): Tool | undefined {
  return TOOLS.find((t) => t.slug === slug);
}

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');

/** Filtra i tool per query su nome, descrizione e keyword. */
export function searchTools(query: string): Tool[] {
  const q = normalize(query.trim());
  if (!q) return TOOLS;
  return TOOLS.filter((t) => {
    const haystack = normalize([t.name, t.description, ...t.keywords].join(' '));
    return haystack.includes(q);
  });
}
