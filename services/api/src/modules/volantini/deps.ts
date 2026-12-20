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
    instance = {
      catalog: createCatalogStore(db),
      flyers: createFlyerStore(db),
      queue: createDownloadQueue(createDownloadStore(db), {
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
      }),
      searchPlaces,
      reversePlace,
      nearbyFlyers: getNearbyFlyers,
    };
  }
  return instance;
};
