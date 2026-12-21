import { OpenAPIHono } from '@hono/zod-openapi';
import type { Preset } from '@rc/dc/model';
import { beforeEach, expect, it } from 'vitest';

import type { UserContext } from '../../lib/user.ts';
import { describeWithTestDb, newTestUser, testDb } from '../../test/db.ts';
import { volantiniRouter } from './router.ts';
import { fakeDeps } from './test-app.ts';

const preset = (id: string, retailers: string[]): Preset => ({
  id,
  name: id,
  retailers,
  products: [{ name: 'latte' }],
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
});

describeWithTestDb('volantini: preset che cambiano insegne', () => {
  let user = '';
  let dequeued: string[][] = [];
  let added: string[][] = [];

  const app = new OpenAPIHono<UserContext>();
  app.use('*', async (c, next) => {
    c.set('userId', user);
    await next();
  });
  app.route(
    '/',
    volantiniRouter(
      () =>
        fakeDeps({
          queue: {
            ...fakeDeps().queue,
            dequeueRetailers: async (slugs) => void dequeued.push(slugs),
          },
          autoScan: {
            ...fakeDeps().autoScan,
            retailersAdded: async (slugs) => void added.push(slugs),
          },
        }),
      () => testDb(),
    ),
  );
  const put = (presets: Preset[]) =>
    app.request('/presets', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ presets }),
    });

  beforeEach(async () => {
    user = await newTestUser(testDb());
    dequeued = [];
    added = [];
  });

  it("PUT /presets che toglie un'insegna la toglie dalla coda", async () => {
    await put([preset('a', ['conad', 'lidl'])]);
    expect((await put([preset('a', ['conad'])])).status).toBe(204);
    expect(dequeued).toEqual([['lidl']]);
  });

  it("PUT /presets che aggiunge un'insegna avvisa la ricerca automatica con le sole nuove", async () => {
    await put([preset('a', ['conad'])]);
    await put([preset('a', ['conad', 'lidl'])]);
    // Stesse insegne: nessun avviso.
    await put([preset('a', ['lidl', 'conad'])]);
    expect(added).toEqual([['conad'], ['lidl']]);
    expect(dequeued).toEqual([]);
  });
});
