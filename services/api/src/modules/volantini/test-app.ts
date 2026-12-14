import { type ServerType, serve } from '@hono/node-server';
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
  flyers: { saveScan: unused, listForPlace: unused, search: unused, deleteExpired: unused },
  searchPlaces: async (): Promise<PlaceSuggestion[]> => [],
  reversePlace: async (): Promise<Place | null> => null,
  search: async function* () {},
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

/** Un server vero su una porta libera, per provare disconnessioni e stream. */
export const listen = async (app: { fetch: (req: Request) => Response | Promise<Response> }) => {
  let server!: ServerType;
  const port = await new Promise<number>((resolve) => {
    server = serve({ fetch: app.fetch, port: 0, hostname: '127.0.0.1' }, (info) =>
      resolve(info.port),
    );
  });
  return {
    base: `http://127.0.0.1:${port}`,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        (server as { closeAllConnections?: () => void }).closeAllConnections?.();
      }),
  };
};
