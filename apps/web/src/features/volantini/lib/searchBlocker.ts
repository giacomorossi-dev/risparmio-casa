// Why the presets can't be searched yet, as App.tsx of dove-conviene said it for one.
import type { Preset } from '@rc/dc/model';

import { knownRetailers } from './retailers.ts';
import type { CatalogState } from './useCatalog.ts';

/** The presets that can be searched: with retailers the catalog knows, and products. */
export const searchable = (presets: readonly Preset[], bySlug: CatalogState['bySlug']): Preset[] =>
  presets.filter((p) => p.products.length > 0 && knownRetailers(p.retailers, bySlug).length > 0);

/** Why none of the presets can be searched yet; null when one can. */
export function searchBlocker(
  presets: readonly Preset[],
  catalog: Pick<CatalogState, 'status' | 'retailers' | 'bySlug' | 'error'>,
  /** Downloaded flyers near the place; null while they are not known yet. */
  downloaded: number | null,
): string | null {
  if (presets.length === 0) return 'Crea un preset';
  if (catalog.error) return 'Elenco delle insegne non disponibile';
  if (catalog.retailers.length === 0) {
    return catalog.status?.building
      ? 'Elenco delle insegne in preparazione'
      : 'Elenco delle insegne non ancora caricato';
  }
  if (!presets.some((p) => knownRetailers(p.retailers, catalog.bySlug).length > 0)) {
    return 'I preset non hanno negozi';
  }
  if (searchable(presets, catalog.bySlug).length === 0) return 'I preset non hanno prodotti';
  if (downloaded === 0) return 'Nessun volantino ancora letto per questi negozi';
  return null;
}
