// I preset insieme: quelli del filtro, i preset di un prodotto o di un'insegna, i
// prodotti da cercare e l'unione delle ricerche (una per preset).

import { type Flyer, type Preset, type Product, sameRuleName } from '@rc/dc/model';

/** In ordine alfabetico. */
export const sortedPresets = (presets: readonly Preset[]): Preset[] =>
  presets.toSorted((a, b) => a.name.localeCompare(b.name, 'it'));

/** I preset del filtro: quello scelto, o tutti se non se ne sceglie uno o non c'è più. */
export function scopedPresets(presets: readonly Preset[], id: string | null): Preset[] {
  const chosen = presets.find((p) => p.id === id);
  return chosen ? [chosen] : sortedPresets(presets);
}

/** I preset che cercano un prodotto con questo nome. */
export const presetsOfProduct = (presets: readonly Preset[], name: string): Preset[] =>
  sortedPresets(presets).filter((p) => p.products.some((r) => sameRuleName(r.name, name)));

/** I preset che hanno questa insegna. */
export const presetsOfShop = (
  presets: readonly Preset[],
  slug: string | null | undefined,
): Preset[] => (slug ? sortedPresets(presets).filter((p) => p.retailers.includes(slug)) : []);

export const presetsText = (presets: readonly Preset[]): string =>
  presets.map((p) => p.name).join(', ');

/** I prodotti cercati, preset in ordine e regole nel loro: un nome una volta, vince il primo. */
export function searchedNames(presets: readonly Preset[]): string[] {
  const out: string[] = [];
  for (const preset of sortedPresets(presets))
    for (const { name } of preset.products)
      if (!out.some((n) => sameRuleName(n, name))) out.push(name);
  return out;
}

/** Quante insegne diverse si leggono, con la bozza al posto del preset che si modifica. */
export function shopCount(
  presets: readonly Preset[],
  edited: { id: string | null; retailers: readonly string[] },
): number {
  const others = presets.filter((p) => p.id !== edited.id).flatMap((p) => p.retailers);
  return new Set([...others, ...edited.retailers]).size;
}

/** La risposta della ricerca di un preset. */
export interface PresetResult {
  presetId: string;
  flyers: Flyer[];
}

const productKey = (p: Product) => JSON.stringify([p.name, p.page, p.price, p.query]);

/**
 * I volantini trovati dalle ricerche di questi preset: lo stesso volantino (stesso
 * indirizzo) una volta, con i prodotti di tutte, la stessa riga una volta.
 */
export function mergeResults(
  results: readonly PresetResult[],
  presetIds: ReadonlySet<string>,
): Flyer[] {
  const flyers = new Map<string, { flyer: Flyer; seen: Set<string> }>();
  for (const result of results) {
    if (!presetIds.has(result.presetId)) continue;
    for (const flyer of result.flyers) {
      const key = flyer.url ?? JSON.stringify([flyer.name, flyer.title, flyer.imageUrl]);
      let into = flyers.get(key);
      if (!into) {
        into = { flyer: { ...flyer, products: [] }, seen: new Set() };
        flyers.set(key, into);
      }
      addProducts(into, flyer.products ?? []);
    }
  }
  return [...flyers.values()].map((f) => f.flyer);
}

function addProducts(into: { flyer: Flyer; seen: Set<string> }, products: readonly Product[]) {
  for (const product of products) {
    const id = productKey(product);
    if (into.seen.has(id)) continue;
    into.seen.add(id);
    into.flyer.products?.push(product);
  }
}
