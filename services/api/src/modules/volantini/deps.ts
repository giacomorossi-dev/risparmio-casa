import type { Flyer, Place, PlaceSuggestion, ProductQuery, ScrapeMessage } from '@rc/dc/model';
import {
  fetchFlyerPage,
  getNearbyFlyers,
  reversePlace,
  scrapeFlyersStream,
  searchPlaces,
  untilAborted,
} from '@rc/dc/server';

import { getDb } from '../../lib/request.ts';
import { type CatalogStore, createCatalogStore } from './catalog-store.ts';
import { createFlyerStore, type FlyerStore } from './flyer-store.ts';

export interface VolantiniDeps {
  catalog: CatalogStore;
  flyers: FlyerStore;
  searchPlaces: (q: string) => Promise<PlaceSuggestion[]>;
  reversePlace: (lat: number, lng: number) => Promise<Place | null>;
  /** Lo stream di ricerca; di default scrapeFlyersStream con getNearbyFlyers e la pagina letta da dc (fino al Task 7). */
  search: (
    req: { place: Place; retailers: Flyer[]; products: ProductQuery[] },
    signal: AbortSignal,
  ) => AsyncGenerator<ScrapeMessage>;
}

let instance: VolantiniDeps | undefined;

/** Istanze uniche del processo, create alla prima chiamata con getDb(). */
export const defaultVolantiniDeps = (): VolantiniDeps => {
  if (!instance) {
    const db = getDb();
    const catalog = createCatalogStore(db);
    const flyers = createFlyerStore(db);
    instance = {
      catalog,
      flyers,
      searchPlaces,
      reversePlace,
      search: ({ place, retailers, products }, signal) =>
        scrapeFlyersStream(
          place,
          retailers,
          products,
          {
            nearbyFlyers: getNearbyFlyers,
            flyerPage: (f, s) => untilAborted(fetchFlyerPage(f.url ?? ''), s),
          },
          signal,
        ),
    };
  }
  return instance;
};
