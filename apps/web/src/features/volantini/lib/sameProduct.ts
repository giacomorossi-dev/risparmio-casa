// Lo stesso prodotto in più insegne diventa una voce sola.
// Due nomi sono lo stesso prodotto se hanno gli stessi numeri (formato,
// pezzi, grammi) e quasi le stesse lettere: il modello a volte sbaglia una
// lettera ("DETERSIGIVO") o scrive in maiuscolo.

import type { RowData } from '@rc/dc/model';

export interface SameProduct {
  key: string;
  /** Il nome scritto meglio fra quelli letti. */
  name: string;
  /** Un'offerta per negozio, la più economica, dalla più economica. */
  offers: RowData[];
  low: number | null;
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** "BUONE FESTE" diventa "Buone feste"; i titoli già scritti piano restano. */
export function calmTitle(s: string): string {
  return s === s.toUpperCase() ? s.charAt(0) + s.slice(1).toLowerCase() : s;
}

const numbers = (s: string) => (s.match(/\d+(?:[.,]\d+)?/g) ?? []).map((n) => n.replace(',', '.'));
const letters = (s: string) =>
  fold(s)
    .replace(/[^a-z]+/g, ' ')
    .trim();

function bigrams(s: string): Map<string, number> {
  const m = new Map<string, number>();
  for (let i = 0; i < s.length - 1; i++) {
    const b = s.slice(i, i + 2);
    m.set(b, (m.get(b) ?? 0) + 1);
  }
  return m;
}

const SAME = 0.82;

interface Parts {
  numbers: string;
  letters: string;
  /** Le coppie di lettere, contate una volta sola per nome. */
  grams: Map<string, number>;
  /** Quante coppie in tutto. */
  size: number;
}

// Gli stessi nomi tornano a ogni tasto dei filtri e a ogni rilettura: le parti si calcolano una volta.
const partsCache = new Map<string, Parts>();
const PARTS_CACHE_MAX = 20_000;

function partsOf(name: string): Parts {
  const cached = partsCache.get(name);
  if (cached) return cached;
  if (partsCache.size >= PARTS_CACHE_MAX) partsCache.clear();
  const l = letters(name);
  const parts = {
    numbers: numbers(name).sort().join(' '),
    letters: l,
    grams: bigrams(l),
    size: Math.max(l.length - 1, 0),
  };
  partsCache.set(name, parts);
  return parts;
}

/** Somiglianza fra 0 e 1 (coefficiente di Dice sulle coppie di lettere). */
function similarity(a: Parts, b: Parts): number {
  const total = a.size + b.size;
  if (total === 0) return 0;
  // Lunghezze troppo diverse non arrivano alla soglia: inutile contare.
  if ((2 * Math.min(a.size, b.size)) / total < SAME) return 0;
  const [small, big] = a.grams.size <= b.grams.size ? [a, b] : [b, a];
  let common = 0;
  for (const [k, v] of small.grams) common += Math.min(v, big.grams.get(k) ?? 0);
  return (2 * common) / total;
}

/** Stessi numeri e lettere uguali o quasi (anche nomi di una lettera sola). */
const sameParts = (a: Parts, b: Parts) =>
  a.numbers === b.numbers && (a.letters === b.letters || similarity(a, b) >= SAME);

/** I numeri di un nome (formato, pezzi, grammi), in ordine: due prodotti uguali li hanno uguali. */
export const numbersOf = (name: string): string => partsOf(name).numbers;

/** Stessi numeri e lettere quasi uguali: lo stesso prodotto letto in due volantini. */
export const isSameProduct = (a: string, b: string): boolean => sameParts(partsOf(a), partsOf(b));

/** Quanto è scritto piano un nome: la quota di minuscole fra le lettere. */
const calm = (s: string) => {
  const l = s.replace(/[^\p{L}]/gu, '');
  return l.length === 0 ? 0 : l.replace(/\p{Lu}/gu, '').length / l.length;
};

interface Bucket extends Parts {
  names: string[];
  offers: RowData[];
}

/** Le offerte di una ricerca, raggruppate per prodotto e ordinate per prezzo. */
export function sameProducts(rows: readonly RowData[]): SameProduct[] {
  const buckets: Bucket[] = [];
  // Si confrontano solo i prodotti con gli stessi numeri.
  const byNumbers = new Map<string, Bucket[]>();
  for (const r of rows) {
    const parts = partsOf(r.productName);
    const same = byNumbers.get(parts.numbers) ?? [];
    const b = same.find((x) => sameParts(x, parts));
    if (!b) {
      const bucket = { ...parts, names: [r.productName], offers: [r] };
      buckets.push(bucket);
      same.push(bucket);
      byNumbers.set(parts.numbers, same);
      continue;
    }
    b.names.push(r.productName);
    b.offers.push(r);
  }
  return buckets
    .map((b) => {
      // Lo stesso negozio in due volantini (o due pagine): conta il prezzo più basso.
      const offers = [...b.offers]
        .sort(
          (x, y) => (x.price ?? Number.POSITIVE_INFINITY) - (y.price ?? Number.POSITIVE_INFINITY),
        )
        .filter((o, i, all) => all.findIndex((x) => x.flyerName === o.flyerName) === i);
      const name = [...b.names].sort((x, y) => calm(y) - calm(x))[0] ?? '';
      return { key: `${b.numbers}|${b.letters}`, name, offers, low: offers[0]?.price ?? null };
    })
    .sort((x, y) => (x.low ?? Number.POSITIVE_INFINITY) - (y.low ?? Number.POSITIVE_INFINITY));
}
