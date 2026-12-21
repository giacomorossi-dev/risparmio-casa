// La tabella delle Offerte: le offerte di ogni ricerca raggruppate per ricerca
// o per insegna, e ordinate per prezzo, prezzo al chilo o nome. Lo stesso
// prodotto in più insegne resta una voce sola (`sameProducts`).

import type { RowData } from '@rc/dc/model';

import { type UnitPrice, unitPrice } from './price.ts';
import { differentPrices, type ProductGroup } from './results.ts';
import { sameProducts } from './sameProduct.ts';

export type Grouping = 'ricerca' | 'negozio';
export type SortKey = 'prezzo' | 'unitario' | 'nome';

export interface OfferLine {
  row: RowData;
  /** Lo stesso prodotto qui costa meno che nelle altre insegne. */
  lowest: boolean;
  /** Al chilo o al litro, se il nome dice il formato. */
  unit: UnitPrice | null;
}

export interface ProductBlock {
  key: string;
  /** Il nome scritto meglio fra quelli letti. */
  name: string;
  /** La ricerca del preset che l'ha trovato. */
  query: string;
  /** Un'offerta per insegna, dalla più economica; per insegna, una sola. */
  lines: OfferLine[];
}

export interface Section {
  key: string;
  /** La ricerca, o l'insegna. */
  title: string;
  /** Per il logo, raggruppando per insegna. */
  retailerSlug?: string | undefined;
  products: ProductBlock[];
}

function blocksOf(group: ProductGroup): ProductBlock[] {
  return sameProducts(group.rows).map((p) => {
    const marks = differentPrices(p.offers);
    return {
      key: p.key,
      name: p.name,
      query: group.query,
      lines: p.offers.map((row) => ({
        row,
        lowest: marks && row.price === p.low,
        unit: unitPrice(p.name, row.price),
      })),
    };
  });
}

const last = Number.POSITIVE_INFINITY;
const priceOf = (b: ProductBlock) => b.lines[0]?.row.price ?? last;
const unitOf = (b: ProductBlock) => b.lines[0]?.unit?.value ?? last;
const byName = (a: ProductBlock, b: ProductBlock) => a.name.localeCompare(b.name, 'it');

const COMPARE: Record<SortKey, (a: ProductBlock, b: ProductBlock) => number> = {
  prezzo: (a, b) => priceOf(a) - priceOf(b) || byName(a, b),
  unitario: (a, b) => unitOf(a) - unitOf(b) || priceOf(a) - priceOf(b) || byName(a, b),
  nome: byName,
};

/** Infinity − Infinity è NaN: due voci senza prezzo vanno per nome. */
const sorted = (blocks: readonly ProductBlock[], sort: SortKey) =>
  blocks.toSorted((a, b) => COMPARE[sort](a, b) || 0);

function byShop(blocks: readonly ProductBlock[]): Section[] {
  const shops = new Map<string, Section>();
  const seen = new Set<string>();
  for (const block of blocks) {
    for (const line of block.lines) {
      const shop = line.row.flyerName;
      // La stessa voce trovata da due ricerche, nella stessa insegna: una volta.
      if (seen.has(`${shop}|${block.key}`)) continue;
      seen.add(`${shop}|${block.key}`);
      let section = shops.get(shop);
      if (!section) {
        section = { key: `negozio:${shop}`, title: shop, retailerSlug: undefined, products: [] };
        shops.set(shop, section);
      }
      section.retailerSlug ??= line.row.retailerSlug;
      section.products.push({ ...block, lines: [line] });
    }
  }
  return [...shops.values()].sort((a, b) => a.title.localeCompare(b.title, 'it'));
}

/** Le sezioni della tabella, già ordinate. Per ricerca ci sono anche quelle senza offerte. */
export function offerSections(
  groups: readonly ProductGroup[],
  grouping: Grouping,
  sort: SortKey,
): Section[] {
  if (grouping === 'negozio')
    return byShop(groups.flatMap(blocksOf)).map((s) => ({
      ...s,
      products: sorted(s.products, sort),
    }));
  return groups.map((g) => ({
    key: `ricerca:${g.query}`,
    title: g.query,
    products: sorted(blocksOf(g), sort),
  }));
}
