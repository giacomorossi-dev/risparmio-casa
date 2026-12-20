// Prototipo: lo stesso prodotto in più negozi diventa una voce sola.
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

/**
 * La parola cercata è l'inizio di una parola del nome: "gelato" trova
 * "Gelato Carte d'Or" ma non "surgelato". Ogni parola cercata deve esserci.
 */
export function startsAWord(name: string, query: string): boolean {
  const words = fold(name).split(/[^a-z0-9]+/);
  return fold(query)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .every((q) => words.some((w) => w.startsWith(q)));
}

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

/** Somiglianza fra 0 e 1 (coefficiente di Dice sulle coppie di lettere). */
function similarity(a: string, b: string): number {
  const A = bigrams(a);
  const B = bigrams(b);
  let common = 0;
  let total = 0;
  for (const [k, v] of A) {
    common += Math.min(v, B.get(k) ?? 0);
    total += v;
  }
  for (const v of B.values()) total += v;
  return total === 0 ? 0 : (2 * common) / total;
}

const SAME = 0.82;

/** Quanto è scritto piano un nome: la quota di minuscole fra le lettere. */
const calm = (s: string) => {
  const l = s.replace(/[^\p{L}]/gu, '');
  return l.length === 0 ? 0 : l.replace(/\p{Lu}/gu, '').length / l.length;
};

interface Bucket {
  numbers: string;
  letters: string;
  names: string[];
  offers: RowData[];
}

/** Le offerte di una ricerca, raggruppate per prodotto e ordinate per prezzo. */
export function sameProducts(rows: RowData[]): SameProduct[] {
  const buckets: Bucket[] = [];
  for (const r of rows) {
    const n = numbers(r.productName).sort().join(' ');
    const l = letters(r.productName);
    const b = buckets.find((x) => x.numbers === n && similarity(x.letters, l) >= SAME);
    if (!b) {
      buckets.push({ numbers: n, letters: l, names: [r.productName], offers: [r] });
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
