import { parseNumber } from '../../../lib/calc/parse.ts';
import {
  type PriceComparison,
  type PricePer,
  type PriceRow,
  type PriceUnit,
  readQuantity,
  unitPriceDecimals,
} from '../../../lib/calc/shopping.ts';

// «Quale conviene?»: le righe dei prodotti (l'unità che segue il primo, quella scritta nella
// quantità), il verdetto e la voce dello storico. Logica pura, la pagina sta in Shopping.tsx.

export interface PriceRowInput {
  id: number;
  price: string;
  quantity: string;
  unit: PriceUnit;
  /** Scelta a mano (dal menu o scritta nella quantità): il primo prodotto non la cambia più. */
  unitByHand: boolean;
}

export const UNIT_OPTIONS: { value: PriceUnit; label: string; one: string }[] = [
  { value: 'g', label: 'g', one: 'g' },
  { value: 'kg', label: 'kg', one: 'kg' },
  { value: 'ml', label: 'ml', one: 'ml' },
  { value: 'cl', label: 'cl', one: 'cl' },
  { value: 'l', label: 'l', one: 'l' },
  { value: 'pz', label: 'pezzi', one: 'pezzo' },
  { value: 'lavaggi', label: 'lavaggi', one: 'lavaggio' },
  { value: 'capsule', label: 'capsule', one: 'capsula' },
  { value: 'rotoli', label: 'rotoli', one: 'rotolo' },
  { value: 'strappi', label: 'strappi', one: 'strappo' },
];

const UNITS = new Set<string>(UNIT_OPTIONS.map((o) => o.value));
const MIN_ROWS = 2;
const MAX_ROWS = 6;

export const PER_TEXT: Record<PricePer, string> = {
  kg: 'al kg',
  l: 'al litro',
  pz: 'al pezzo',
  lavaggio: 'al lavaggio',
  capsula: 'alla capsula',
  rotolo: 'al rotolo',
  strappo: 'allo strappo',
};

export const PER_NAME: Record<PricePer, string> = {
  kg: 'chili',
  l: 'litri',
  pz: 'pezzi',
  lavaggio: 'lavaggi',
  capsula: 'capsule',
  rotolo: 'rotoli',
  strappo: 'strappi',
};

const euro = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });
const pct = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 });
const euroByDecimals = new Map(
  ([2, 3, 4] as const).map((d) => [
    d,
    new Intl.NumberFormat('it-IT', {
      style: 'currency',
      currency: 'EUR',
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    }),
  ]),
);

/** «1,29 € al litro», «0,0045 € allo strappo». */
export function unitPriceText(value: number, per: PricePer): string {
  const format = euroByDecimals.get(unitPriceDecimals(value)) ?? euro;
  return `${format.format(value)} ${PER_TEXT[per]}`;
}

export function emptyRow(id: number, unit: PriceUnit): PriceRowInput {
  return { id, price: '', quantity: '', unit, unitByHand: false };
}

/**
 * L'unità scelta a mano per una riga; scelta sul primo prodotto vale anche per chi non l'ha
 * scelta, così `unit` è sempre l'unità che si vede (e resta togliendo il primo).
 */
export function chooseUnit(rows: PriceRowInput[], id: number, unit: PriceUnit): PriceRowInput[] {
  const first = rows[0]?.id === id;
  return rows.map((r) => {
    if (r.id === id) return { ...r, unit, unitByHand: true };
    return first && !r.unitByHand ? { ...r, unit } : r;
  });
}

/** La quantità scritta; un'unità in fondo («500 ml») vale come scelta a mano. */
export function typeQuantity(rows: PriceRowInput[], id: number, quantity: string): PriceRowInput[] {
  const written = rows.map((r) => (r.id === id ? { ...r, quantity } : r));
  const { unit } = readQuantity(quantity);
  return unit ? chooseUnit(written, id, unit) : written;
}

export function priceRowOf(row: PriceRowInput): PriceRow | null {
  const price = parseNumber(row.price);
  const { quantity } = readQuantity(row.quantity);
  return Number.isNaN(price) || Number.isNaN(quantity) ? null : { price, quantity, unit: row.unit };
}

const ordinal = (index: number) => `il ${index + 1}°`;

function listOf(items: string[]): string {
  return items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} e ${items.at(-1)}`;
}

/** La prima frase del verdetto, senza il punto; null se non c'è ancora un confronto. */
function headline(cmp: PriceComparison): string | null {
  const first = cmp.winners[0];
  const best = first === undefined ? null : cmp.rows[first];
  if (!best) return null;
  const price = unitPriceText(best.value, best.per);
  if (cmp.allEqual) return `Costano uguale: ${price}`;
  if (cmp.winners.length > 1) return `Convengono ${listOf(cmp.winners.map(ordinal))}: ${price}`;
  return `Conviene ${ordinal(first as number)}: ${price}`;
}

function mixedText(cmp: PriceComparison): string {
  const names = [...new Set(cmp.rows.flatMap((r) => (r ? [PER_NAME[r.per]] : [])))];
  return `Non si confrontano ${listOf(names)}: scegli unità dello stesso tipo.`;
}

/** Il verdetto in cima; null finché non ci sono almeno due prodotti da confrontare. */
export function verdictText(cmp: PriceComparison): string | null {
  if (cmp.mixed) return mixedText(cmp);
  const head = headline(cmp);
  if (head === null) return null;
  const compared = cmp.rows.flatMap((r, i) => (r ? [i] : []));
  const loser = compared.find((i) => !cmp.winners.includes(i));
  const extra = loser === undefined ? null : (cmp.rows[loser]?.extraPct ?? null);
  if (compared.length === 2 && loser !== undefined && extra !== null) {
    return `${head}. Il ${loser + 1}° costa il ${pct.format(extra)}% in più.`;
  }
  return `${head}.`;
}

function quantityText(row: PriceRowInput, quantity: number): string {
  const option = UNIT_OPTIONS.find((o) => o.value === row.unit);
  const label = quantity === 1 ? option?.one : option?.label;
  return `${readQuantity(row.quantity).text} ${label ?? row.unit}`;
}

/** La voce dello storico: il verdetto (o il prezzo per unità del prodotto solo) e i prodotti. */
export function entrySummary(
  rows: PriceRowInput[],
  cmp: PriceComparison,
): { result: string; detail: string } | null {
  if (cmp.mixed) return null;
  const parts = rows.flatMap((r) => {
    const parsed = priceRowOf(r);
    return parsed ? [`${quantityText(r, parsed.quantity)} a ${euro.format(parsed.price)}`] : [];
  });
  const only = cmp.rows.filter((r) => r !== null);
  let result = headline(cmp);
  if (result === null && only.length === 1 && only[0]) {
    result = unitPriceText(only[0].value, only[0].per);
  }
  return result === null || parts.length === 0 ? null : { result, detail: parts.join(' · ') };
}

function isRow(value: unknown): value is PriceRowInput {
  if (typeof value !== 'object' || value === null) return false;
  const r = value as Record<string, unknown>;
  return (
    typeof r.id === 'number' &&
    typeof r.price === 'string' &&
    typeof r.quantity === 'string' &&
    typeof r.unit === 'string' &&
    UNITS.has(r.unit) &&
    typeof r.unitByHand === 'boolean'
  );
}

/** Le righe di una voce dello storico, se sono ancora buone (da 2 a 6, della forma giusta). */
export function rowsFrom(value: unknown): PriceRowInput[] | null {
  if (!Array.isArray(value) || value.length < MIN_ROWS || value.length > MAX_ROWS) return null;
  return value.every(isRow) ? value.map((r) => ({ ...r })) : null;
}
