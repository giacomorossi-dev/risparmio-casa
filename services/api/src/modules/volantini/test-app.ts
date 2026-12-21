import { OpenAPIHono } from '@hono/zod-openapi';
import type { Place, PlaceSuggestion } from '@rc/dc/model';
import { HTTPException } from 'hono/http-exception';

import type { UserContext } from '../../lib/user.ts';
import type { VolantiniDeps } from './deps.ts';
import { volantiniRouter } from './router.ts';

const unused = () => {
  throw new Error('non usata in questo test');
};

/** Dipendenze finte: nessun test tocca la rete o il DB. */
export const fakeDeps = (overrides: Partial<VolantiniDeps> = {}): VolantiniDeps => ({
  catalog: {
    getCatalog: async () => [],
    getStatus: async () => ({
      updatedAt: null,
      count: 0,
      building: false,
      progress: null,
      error: null,
    }),
    update: async () => ({
      updatedAt: null,
      count: 0,
      building: true,
      progress: null,
      error: null,
    }),
    startAutoUpdate: unused,
    importList: unused,
  },
  flyers: {
    saveScan: unused,
    listForPlace: unused,
    search: unused,
    deleteExpired: unused,
    toQueue: unused,
  },
  queue: {
    enqueue: unused,
    cancel: unused,
    dequeueRetailers: unused,
    resume: unused,
    start: unused,
    hold: unused,
    state: unused,
    activity: unused,
    level: unused,
    setLevel: unused,
    readAll: unused,
    onlyGroceries: unused,
    setOnlyGroceries: unused,
    settled: unused,
  },
  autoScan: {
    start: unused,
    check: unused,
    retailersAdded: unused,
    status: unused,
    searching: () => false,
  },
  searchPlaces: async (): Promise<PlaceSuggestion[]> => [],
  reversePlace: async (): Promise<Place | null> => null,
  nearbyFlyers: unused,
  ...overrides,
});

/** Come app.ts: il router dopo un middleware che imposta userId, con gli stessi errori. */
export const testApp = (deps: VolantiniDeps) => {
  const app = new OpenAPIHono<UserContext>();
  app.onError((err, c) =>
    err instanceof HTTPException
      ? c.json({ code: err.status, message: err.message }, err.status)
      : c.json({ code: 500, message: 'Errore interno del server' }, 500),
  );
  app.use('*', async (c, next) => {
    c.set('userId', 'test-user');
    await next();
  });
  app.route(
    '/',
    volantiniRouter(() => deps),
  );
  return app;
};
