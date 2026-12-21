import { getOrCreateLocalUser } from '@rc/db';
import type { Place, PlaceSuggestion } from '@rc/dc/model';
import {
  fetchFlyerMeta,
  fetchImage,
  getNearbyFlyers,
  listPages,
  type NearbyFlyers,
  reversePlace,
  searchPlaces,
} from '@rc/dc/server';
import {
  fitForModel,
  loadedModelBytes,
  OLLAMA_DEFAULT_URL,
  ollamaReady,
  readPage,
  unloadModel,
} from '@rc/reader';

import { getDb } from '../../lib/request.ts';
import { type AutoScan, createAutoScan } from './auto-scan.ts';
import { createAutoScanStore } from './auto-scan-store.ts';
import { type CatalogStore, createCatalogStore } from './catalog-store.ts';
import {
  availableMemory,
  createDownloadQueue,
  type DownloadQueue,
  wait,
} from './download-queue.ts';
import { createDownloadStore } from './download-store.ts';
import { createFlyerStore, type FlyerStore } from './flyer-store.ts';

export interface VolantiniDeps {
  catalog: CatalogStore;
  flyers: FlyerStore;
  queue: DownloadQueue;
  autoScan: AutoScan;
  searchPlaces: (q: string) => Promise<PlaceSuggestion[]>;
  reversePlace: (lat: number, lng: number) => Promise<Place | null>;
  nearbyFlyers: NearbyFlyers;
}

let instance: VolantiniDeps | undefined;

/** Istanze uniche del processo, create alla prima chiamata con getDb(). */
export const defaultVolantiniDeps = (): VolantiniDeps => {
  if (!instance) {
    const db = getDb();
    const ollamaUrl = () => process.env.OLLAMA_URL ?? OLLAMA_DEFAULT_URL;
    const catalog = createCatalogStore(db);
    const flyers = createFlyerStore(db);
    const queue = createDownloadQueue(createDownloadStore(db), {
      meta: fetchFlyerMeta,
      pages: listPages,
      image: fetchImage,
      fit: fitForModel,
      read: (jpeg, signal, { stopOnOther }) =>
        readPage(jpeg, { url: ollamaUrl(), signal, stopOnOther }),
      ready: () => ollamaReady({ url: ollamaUrl() }),
      availableMemory,
      loadedModelBytes: () => loadedModelBytes({ url: ollamaUrl() }),
      wait,
      unload: () => unloadModel({ url: ollamaUrl() }),
      now: Date.now,
    });
    instance = {
      catalog,
      flyers,
      queue,
      autoScan: createAutoScan({
        db,
        userId: async () => (await getOrCreateLocalUser(db)).id,
        catalog,
        flyers,
        queue,
        nearbyFlyers: getNearbyFlyers,
        store: createAutoScanStore(db),
        now: () => new Date(),
      }),
      searchPlaces,
      reversePlace,
      nearbyFlyers: getNearbyFlyers,
    };
  }
  return instance;
};
