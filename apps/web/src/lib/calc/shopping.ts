// Conti della spesa: prezzo al kg, al litro o al pezzo, che sconto è, buono spesa.

export type PriceUnit = 'g' | 'kg' | 'ml' | 'cl' | 'l' | 'pz';
export type PricePer = 'kg' | 'l' | 'pz';

/** Quante unità ci stanno in un kg, in un litro o in un pezzo (si divide: niente 0,001 inesatti). */
const UNITS: Record<PriceUnit, { per: PricePer; size: number }> = {
  g: { per: 'kg', size: 1000 },
  kg: { per: 'kg', size: 1 },
  ml: { per: 'l', size: 1000 },
  cl: { per: 'l', size: 100 },
  l: { per: 'l', size: 1 },
  pz: { per: 'pz', size: 1 },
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
  /** La riga più conveniente (la prima, a pari prezzo); null senza confronto. */
  best: number | null;
  /** Unità di tipo diverso (kg con litri): non si confrontano. */
  mixed: boolean;
}

/** Per confrontare: al milionesimo di euro, così un pareggio non lo decidono gli arrotondamenti. */
const key = (value: number) => Math.round(value * 1e6);

/**
 * Confronta i prodotti per prezzo al kg, al litro o al pezzo; le righe null restano fuori.
 * Il più conveniente c'è solo con almeno due prodotti dello stesso tipo di unità.
 */
export function comparePrices(rows: (PriceRow | null)[]): PriceComparison {
  const prices = rows.map((r) => (r ? unitPriceOf(r.price, r.quantity, r.unit) : null));
  const pers = new Set(prices.flatMap((p) => (p ? [p.per] : [])));
  const mixed = pers.size > 1;
  const compared = prices.filter((p) => p !== null).length;
  let best: number | null = null;
  if (!mixed && compared >= 2) {
    prices.forEach((p, i) => {
      const current = best === null ? null : prices[best];
      if (p && (!current || key(p.value) < key(current.value))) best = i;
    });
  }
  const bestValue = best === null ? null : (prices[best]?.value ?? null);
  return {
    rows: prices.map((p) => (p ? { ...p, extraPct: extraOf(p.value, bestValue) } : null)),
    best,
    mixed,
  };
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
