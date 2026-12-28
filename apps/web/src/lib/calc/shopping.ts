import { parseQuantity } from './parse.ts';

// Conti della spesa: prezzo al kg, al litro, al pezzo o per uso (al lavaggio, alla capsula,
// al rotolo, allo strappo), che sconto è, buono spesa.

export type PriceUnit =
  | 'g'
  | 'kg'
  | 'ml'
  | 'cl'
  | 'l'
  | 'pz'
  | 'lavaggi'
  | 'capsule'
  | 'rotoli'
  | 'strappi';
export type PricePer = 'kg' | 'l' | 'pz' | 'lavaggio' | 'capsula' | 'rotolo' | 'strappo';

/** Quante unità ci stanno in un kg, in un litro o in un pezzo (si divide: niente 0,001 inesatti). */
const UNITS: Record<PriceUnit, { per: PricePer; size: number }> = {
  g: { per: 'kg', size: 1000 },
  kg: { per: 'kg', size: 1 },
  ml: { per: 'l', size: 1000 },
  cl: { per: 'l', size: 100 },
  l: { per: 'l', size: 1 },
  pz: { per: 'pz', size: 1 },
  lavaggi: { per: 'lavaggio', size: 1 },
  capsule: { per: 'capsula', size: 1 },
  rotoli: { per: 'rotolo', size: 1 },
  strappi: { per: 'strappo', size: 1 },
};

export interface UnitPrice {
  value: number;
  per: PricePer;
}

/** Il prezzo al kg, al litro o al pezzo; null se la quantità non è più di zero. */
export function unitPriceOf(price: number, quantity: number, unit: PriceUnit): UnitPrice | null {
  if (!(quantity > 0)) return null;
  const { per, size } = UNITS[unit];
  return { value: price / (quantity / size), per };
}

export interface PriceRow {
  price: number;
  quantity: number;
  unit: PriceUnit;
}

export interface ComparedRow extends UnitPrice {
  /** Quanto costa di più del più conveniente, in percentuale; null se non si confronta. */
  extraPct: number | null;
}

export interface PriceComparison {
  rows: (ComparedRow | null)[];
  /** Le righe più convenienti (tutte quelle al prezzo più basso); vuoto senza confronto. */
  winners: number[];
  /** Costano tutte uguale (almeno due a confronto). */
  allEqual: boolean;
  /** Unità di tipo diverso (kg con litri, lavaggi con capsule): non si confrontano. */
  mixed: boolean;
}

/** Per confrontare: al milionesimo di euro, così un pareggio non lo decidono gli arrotondamenti. */
const key = (value: number) => Math.round(value * 1e6);

/**
 * Confronta i prodotti per prezzo al kg, al litro, al pezzo o per uso; le righe null restano
 * fuori. I più convenienti ci sono solo con almeno due prodotti dello stesso tipo di unità, e
 * a pari prezzo lo sono tutti i pari.
 */
export function comparePrices(rows: (PriceRow | null)[]): PriceComparison {
  const prices = rows.map((r) => (r ? unitPriceOf(r.price, r.quantity, r.unit) : null));
  const pers = new Set(prices.flatMap((p) => (p ? [p.per] : [])));
  const mixed = pers.size > 1;
  const compared = prices.filter((p) => p !== null);
  let bestValue: number | null = null;
  if (!mixed && compared.length >= 2) {
    bestValue = Math.min(...compared.map((p) => p.value));
  }
  const winners =
    bestValue === null
      ? []
      : prices.flatMap((p, i) => (p && key(p.value) === key(bestValue) ? [i] : []));
  return {
    rows: prices.map((p) => (p ? { ...p, extraPct: extraOf(p.value, bestValue) } : null)),
    winners,
    allEqual: winners.length >= 2 && winners.length === compared.length,
    mixed,
  };
}

/** I decimali di un prezzo per unità: sotto 0,10 € tre, sotto 0,01 € quattro. */
export function unitPriceDecimals(value: number): 2 | 3 | 4 {
  if (value > 0 && value < 0.01) return 4;
  if (value > 0 && value < 0.1) return 3;
  return 2;
}

const UNIT_WORDS: [RegExp, PriceUnit][] = [
  [/^(?:g|gr|gramm[oi])$/, 'g'],
  [/^(?:kg|chilo|chili|kilo|(?:chilo|kilo)gramm[oi])$/, 'kg'],
  [/^(?:ml|millilitr[oi])$/, 'ml'],
  [/^(?:cl|centilitr[oi])$/, 'cl'],
  [/^(?:l|lt|litro|litri)$/, 'l'],
  [/^(?:pz|pezzo|pezzi|unit[àa])$/, 'pz'],
  [/^lavaggi[oi]?$/, 'lavaggi'],
  [/^capsul[ae]$/, 'capsule'],
  [/^rotol[oi]$/, 'rotoli'],
  [/^strapp[oi]$/, 'strappi'],
];

/**
 * Quanto c'è in una confezione, nella sua unità di base: 500 ml → 0,5 l, 250 g → 0,25 kg,
 * 80 lavaggi → 80. `null` senza quantità o se l'unità non si legge («Pacco da 100»).
 */
export function measureOf(
  qty: number | null,
  unit: string | null,
): { per: PricePer; amount: number } | null {
  if (qty === null || !(qty > 0) || unit === null) return null;
  const word = unit.trim().toLowerCase();
  const found = UNIT_WORDS.find(([pattern]) => pattern.test(word))?.[1];
  if (!found) return null;
  const { per, size } = UNITS[found];
  return { per, amount: qty / size };
}

/** Una parola in fondo: dopo una cifra, uno spazio, un punto o una virgola, o da sola. */
const TRAILING_WORD = /(^|[\d\s.,])([a-zà-ù]+)$/i;

/**
 * Una quantità con l'unità scritta in fondo: «500 ml», «1,5l», «4x125 g», «30 lavaggi».
 * `text` è la quantità senza l'unità; `quantity` NaN se incompleta.
 */
export function readQuantity(input: string): {
  quantity: number;
  unit: PriceUnit | null;
  text: string;
} {
  const match = TRAILING_WORD.exec(input.trim());
  const word = match?.[2]?.toLowerCase() ?? '';
  const unit = UNIT_WORDS.find(([pattern]) => pattern.test(word))?.[1] ?? null;
  const text =
    unit && match
      ? input
          .trim()
          .slice(0, match.index + (match[1]?.length ?? 0))
          .trim()
      : input.trim();
  return { quantity: parseQuantity(text), unit, text };
}

function extraOf(value: number, best: number | null): number | null {
  if (best === null) return null;
  if (key(value) === key(best)) return 0;
  return best > 0 ? (value / best - 1) * 100 : null;
}

/** Che sconto è: dal prezzo di prima a quello di ora. Sconto negativo se costa di più. */
export function priceChange(
  before: number,
  now: number,
): { discountPct: number; saving: number } | null {
  if (!(before > 0)) return null;
  return { discountPct: ((before - now) * 100) / before, saving: before - now };
}

/**
 * Buono spesa («5 € ogni 30 € di spesa»): quanto manca alla soglia e lo sconto reale,
 * il buono diviso la spesa (almeno la soglia).
 */
export function voucherDeal(
  threshold: number,
  voucher: number,
  spent: number,
): { missing: number; realPct: number } | null {
  if (!(threshold > 0)) return null;
  return {
    missing: Math.max(0, threshold - spent),
    realPct: (voucher * 100) / Math.max(spent, threshold),
  };
}
