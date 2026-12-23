// La pagina delle categorie: i prodotti dei preset, i filtri, quanti ne ha ogni
// categoria e l'assegnazione a più prodotti in un colpo.

import {
  assignCategory,
  categoryOf,
  type Preset,
  type ProductCategories,
  productKey,
} from '@rc/dc/model';

import { sortedPresets } from './presetScope.ts';

/** I prodotti di tutti i preset, una volta sola per nome (vince il primo), in ordine alfabetico. */
export function presetProducts(presets: readonly Preset[]): string[] {
  const byKey = new Map<string, string>();
  for (const p of presets.flatMap((x) => x.products)) {
    const key = productKey(p.name);
    if (!byKey.has(key)) byKey.set(key, p.name.trim());
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b, 'it'));
}

/** Prodotto (`productKey`) → i preset che lo hanno, in ordine alfabetico. */
export function productPresets(presets: readonly Preset[]): Map<string, Preset[]> {
  const map = new Map<string, Preset[]>();
  for (const preset of sortedPresets(presets)) {
    for (const key of new Set(preset.products.map((p) => productKey(p.name)))) {
      map.set(key, [...(map.get(key) ?? []), preset]);
    }
  }
  return map;
}

/** Il filtro "tutti i prodotti". */
export const ALL_PRODUCTS = 'tutte';
/** Il filtro "prodotti senza categoria". */
export const WITHOUT_CATEGORY = 'nessuna';

/**
 * `category`: ALL_PRODUCTS, WITHOUT_CATEGORY o l'id di una categoria (uno che non c'è più vale
 * ALL_PRODUCTS); `preset`: solo i suoi prodotti (null o assente: di tutti).
 */
export type ProductFilter = { text: string; category: string; preset?: Preset | null };

/** Il filtro come si vede: quello di una categoria che non c'è più torna "tutti". */
export function shownFilter(filter: string, c: ProductCategories): string {
  const known =
    filter === ALL_PRODUCTS || filter === WITHOUT_CATEGORY || c.list.some((x) => x.id === filter);
  return known ? filter : ALL_PRODUCTS;
}

export function filterProducts(
  products: readonly string[],
  c: ProductCategories,
  f: ProductFilter,
): string[] {
  const text = productKey(f.text);
  const category = shownFilter(f.category, c);
  const inPreset = f.preset ? new Set(f.preset.products.map((p) => productKey(p.name))) : null;
  return products.filter((name) => {
    if (text && !productKey(name).includes(text)) return false;
    if (inPreset && !inPreset.has(productKey(name))) return false;
    if (category === ALL_PRODUCTS) return true;
    const id = categoryOf(c, name)?.id ?? null;
    return category === WITHOUT_CATEGORY ? id === null : id === category;
  });
}

/** Id della categoria → quanti prodotti ha; quelle senza prodotti non ci sono. */
export function categoryCounts(
  products: readonly string[],
  c: ProductCategories,
): Map<string, number> {
  const counts = new Map<string, number>();
  for (const name of products) {
    const id = categoryOf(c, name)?.id;
    if (id !== undefined) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return counts;
}

/** La stessa categoria (o nessuna, con null) a più prodotti. */
export const assignMany = (
  c: ProductCategories,
  names: Iterable<string>,
  id: string | null,
): ProductCategories => [...names].reduce((acc, name) => assignCategory(acc, name, id), c);

/** Le categorie che alcuni prodotti hanno adesso (null: nessuna), da rimettere con `restoreAssignments`. */
export type Assignments = ReadonlyMap<string, string | null>;

export const snapshotAssignments = (c: ProductCategories, names: Iterable<string>): Assignments =>
  new Map([...names].map((name) => [name, categoryOf(c, name)?.id ?? null]));

/** Rimette le categorie salvate; una categoria cancellata nel frattempo diventa nessuna. */
export const restoreAssignments = (c: ProductCategories, before: Assignments): ProductCategories =>
  [...before].reduce(
    (acc, [name, id]) =>
      assignCategory(acc, name, id !== null && acc.list.some((x) => x.id === id) ? id : null),
    c,
  );
