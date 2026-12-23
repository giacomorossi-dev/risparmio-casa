// La tabella delle Offerte: le offerte di ogni ricerca raggruppate per ricerca,
// per insegna o per categoria, e ordinate per prezzo, prezzo al chilo o nome. Lo stesso
// prodotto in più insegne resta una voce sola (`sameProducts`).

import {
  categoryOf,
  type ProductCategories,
  type ProductCategory,
  type RowData,
  sortedCategories,
} from '@rc/dc/model';

import { type UnitPrice, unitPrice } from './price.ts';
import { differentPrices, type ProductGroup } from './results.ts';
import { sameProducts } from './sameProduct.ts';

export type Grouping = 'ricerca' | 'negozio' | 'categoria';

export const NO_CATEGORY = 'Senza categoria';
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
  /** Raggruppando per categoria: la categoria, o null per i prodotti senza. */
  category?: ProductCategory | null | undefined;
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

/**
 * Una sezione per categoria dei prodotti del preset (anche se non trovano
 * niente), in ordine alfabetico, e in fondo quelli senza categoria. Le offerte
 * delle ricerche di una categoria si uniscono prima di formare le voci: la
 * stessa voce trovata da due ricerche è una sola, con i negozi di entrambe.
 */
function byCategory(groups: readonly ProductGroup[], categories: ProductCategories): Section[] {
  const merged = new Map<string | null, ProductGroup>();
  for (const group of groups) {
    const id = categoryOf(categories, group.query)?.id ?? null;
    const into = merged.get(id);
    merged.set(id, into ? { ...into, rows: [...into.rows, ...group.rows] } : group);
  }
  const section = (category: ProductCategory | null): Section => {
    const group = merged.get(category?.id ?? null);
    return {
      key: `categoria:${category?.id ?? ''}`,
      title: category?.name ?? NO_CATEGORY,
      category,
      products: group ? blocksOf(group) : [],
    };
  };
  const named = sortedCategories(categories.list).filter((c) => merged.has(c.id));
  return [...named.map(section), ...(merged.has(null) ? [section(null)] : [])];
}

/** Le sezioni della tabella, già ordinate. Per ricerca ci sono anche quelle senza offerte. */
export function offerSections(
  groups: readonly ProductGroup[],
  grouping: Grouping,
  sort: SortKey,
  categories: ProductCategories,
): Section[] {
  if (grouping === 'categoria')
    return byCategory(groups, categories).map((s) => ({
      ...s,
      products: sorted(s.products, sort),
    }));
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

/** Quante offerte ha un gruppo: le righe di tutti i suoi prodotti. */
export const offerCount = (section: Section): number =>
  section.products.reduce((n, p) => n + p.lines.length, 0);

/** Il gruppo scelto, se c'è ancora; altrimenti il primo. */
export const chosenSection = <T extends { key: string }>(
  sections: readonly T[],
  key: string | undefined,
): T | undefined => sections.find((s) => s.key === key) ?? sections[0];
