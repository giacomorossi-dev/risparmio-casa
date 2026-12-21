// The offers grouped by searched product, kept out of the components so it
// can be tested.
import type { RowData } from '@rc/dc/model';

const fold = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export interface ProductGroup {
  /** The searched product, as typed in the preset. */
  query: string;
  /** Cheapest first; offers without a price last. */
  rows: RowData[];
}

/** "Caffè ", " caffe" and "CAFFÈ" are the same searched product. */
const queryKey = (q: string) => fold(q).trim().replace(/\s+/g, ' ');

/**
 * One group per searched product, in the preset's order, with or without
 * offers. Offers for a product the preset no longer has are dropped: the
 * search starts again by itself and would drop them a moment later.
 */
export function groupByQuery(rows: readonly RowData[], queries: readonly string[]): ProductGroup[] {
  const groups = new Map<string, { query: string; rows: RowData[] }>();
  const add = (query: string) => {
    const key = queryKey(query);
    let group = groups.get(key);
    if (!group) {
      group = { query: query.trim(), rows: [] };
      groups.set(key, group);
    }
    return group;
  };
  for (const q of queries) add(q);
  for (const r of rows) groups.get(queryKey(r.query ?? ''))?.rows.push(r);
  return [...groups.values()].map(({ query, rows }) => ({
    query,
    rows: rows.toSorted((a, b) =>
      a.price === null || b.price === null
        ? Number(a.price === null) - Number(b.price === null)
        : a.price - b.price,
    ),
  }));
}

/** The same product costs differently in different shops (offers without a price don't count). */
export const differentPrices = (offers: readonly RowData[]): boolean =>
  new Set(offers.flatMap((o) => (o.price === null ? [] : [o.price]))).size > 1;
