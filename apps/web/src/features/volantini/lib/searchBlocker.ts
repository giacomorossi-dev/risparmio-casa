// Why the active preset can't be searched yet, as App.tsx of dove-conviene says it.
import type { Preset } from '@rc/dc/model';

import { knownRetailers } from './retailers.ts';
import type { CatalogState } from './useCatalog.ts';

/** Why the active preset can't be searched yet; null when it can. */
export function searchBlocker(
  active: Preset | null,
  catalog: Pick<CatalogState, 'status' | 'retailers' | 'bySlug' | 'error'>,
  /** Downloaded flyers near the place; null while they are not known yet. */
  downloaded: number | null,
): string | null {
  if (!active) return 'Scegli un preset';
  if (catalog.error) return 'Elenco delle insegne non disponibile';
  if (catalog.retailers.length === 0) {
    return catalog.status?.building
      ? 'Elenco delle insegne in preparazione'
      : 'Elenco delle insegne non ancora caricato';
  }
  if (knownRetailers(active.retailers, catalog.bySlug).length === 0) {
    return 'Il preset non ha insegne';
  }
  if (active.products.length === 0) return 'Il preset non ha prodotti';
  if (downloaded === 0) return 'Nessun volantino scaricato: premi Scansiona, poi Scarica';
  return null;
}
