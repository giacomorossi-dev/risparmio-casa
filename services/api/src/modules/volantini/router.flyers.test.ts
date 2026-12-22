// Le route JSON dei volantini: scansione, scaricamento, livello e ricerca locale (dipendenze finte).
import type { Flyer, SavedFlyer } from '@rc/dc/model';
import { CATEGORIES } from '@rc/dc/model';
import { describe, expect, it } from 'vitest';

import type { DownloadQueue } from './download-queue.ts';
import type { FlyerStore } from './flyer-store.ts';
import { fakeDeps, testApp } from './test-app.ts';

const place = { name: 'Rimini', zip: null, lat: 44.0631, lng: 12.5649 };
const category = CATEGORIES[0] as (typeof CATEGORIES)[number];
const conad: Flyer = { name: 'Conad', slug: 'conad', imageUrl: '', category };
const id = '6f1c2f0e-8a0b-4b53-9c34-2f3f6f4f9a10';

const saved: SavedFlyer = {
  id,
  url: 'https://www.doveconviene.it/x/conad/volantino/y?flyerId=1',
  retailerSlug: 'conad',
  retailerName: 'Conad',
  title: null,
  imageUrl: '',
  validity: null,
  expiresOn: null,
  distance: null,
  status: 'idle',
  error: null,
  pagesRead: 0,
  pagesTotal: null,
  productCount: 0,
  expired: false,
  skippedFromPage: null,
  cancelled: false,
};

const post = (
  app: ReturnType<typeof testApp>,
  path: string,
  body: unknown,
  headers = {},
  method = 'POST',
) =>
  app.request(path, {
    method,
    headers: { 'content-type': 'application/json', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

const fakeQueue = (calls: unknown[] = []): DownloadQueue => ({
  enqueue: async (ids) => void calls.push(['enqueue', ids]),
  cancel: async (x) => void calls.push(['cancel', x]),
  dequeueRetailers: async (slugs) => void calls.push(['dequeueRetailers', slugs]),
  resume: () => void calls.push(['resume']),
  start: () => void calls.push(['start']),
  hold: async (reason) => void calls.push(['hold', reason]),
  state: () => ({ state: 'active' }),
  activity: async () => ({ reading: null, waiting: 0 }),
  level: async () => 'medium',
  setLevel: async (level) => void calls.push(['setLevel', level]),
  readAll: async (id) => void calls.push(['readAll', id]),
  onlyGroceries: async () => true,
  setOnlyGroceries: async (value) => void calls.push(['setOnlyGroceries', value]),
  settled: async () => {},
});

describe('route dei volantini', () => {
  it('POST /scan legge le categorie, salva e risponde con elenco, coda ed errori', async () => {
    const saves: unknown[] = [];
    const flyers: FlyerStore = {
      ...fakeDeps().flyers,
      saveScan: async (scan) => {
        saves.push(scan);
        return '2026-12-12T10:00:00.000Z';
      },
      listForPlace: async () => ({ scannedAt: '2026-12-12T10:00:00.000Z', flyers: [saved] }),
      toQueue: async () => [],
    };
    const app = testApp(
      fakeDeps({
        flyers,
        queue: fakeQueue(),
        nearbyFlyers: async () => [{ ...conad, url: saved.url }],
      }),
    );
    const res = await post(app, '/scan', { place, retailers: [conad] });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      scannedAt: '2026-12-12T10:00:00.000Z',
      flyers: [saved],
      queue: { state: 'active' },
      level: 'medium',
      searching: false,
      activity: { reading: null, waiting: 0 },
      errors: [],
    });
    expect(saves).toEqual([
      {
        placeKey: '44.063,12.565',
        retailers: [conad],
        found: {
          flyers: [{ ...conad, url: saved.url }],
          readCategories: [expect.any(String)],
          errors: [],
        },
      },
    ]);
  });

  it("POST /scan senza volantini delle insegne del preset: scannedAt è comunque l'ora della scansione", async () => {
    const app = testApp(
      fakeDeps({
        flyers: {
          ...fakeDeps().flyers,
          saveScan: async () => '2026-12-14T09:00:00.000Z',
          listForPlace: async () => ({ scannedAt: null, flyers: [] }),
          toQueue: async () => [],
        },
        queue: fakeQueue(),
        nearbyFlyers: async () => [],
      }),
    );
    const res = await post(app, '/scan', { place, retailers: [conad] });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ scannedAt: '2026-12-14T09:00:00.000Z', flyers: [] });
  });

  it('POST /scan mette in coda i volantini nuovi', async () => {
    const calls: unknown[] = [];
    const asked: unknown[] = [];
    const app = testApp(
      fakeDeps({
        flyers: {
          ...fakeDeps().flyers,
          saveScan: async () => '2026-12-14T09:00:00.000Z',
          listForPlace: async () => ({ scannedAt: null, flyers: [] }),
          toQueue: async (key, retailers, userId) => {
            asked.push([key, retailers, userId]);
            return ['id-1', 'id-2'];
          },
        },
        queue: fakeQueue(calls),
        nearbyFlyers: async () => [],
      }),
    );
    expect((await post(app, '/scan', { place, retailers: [conad] })).status).toBe(200);
    expect(asked).toEqual([['44.063,12.565', [conad], 'test-user']]);
    expect(calls).toContainEqual(['enqueue', ['id-1', 'id-2']]);
  });

  it('POST /flyers dice se una ricerca automatica è in corso', async () => {
    const app = testApp(
      fakeDeps({
        flyers: {
          ...fakeDeps().flyers,
          listForPlace: async () => ({ scannedAt: null, flyers: [] }),
        },
        queue: fakeQueue(),
        autoScan: { ...fakeDeps().autoScan, searching: () => true },
      }),
    );
    const res = await post(app, '/flyers', { place, retailers: [conad] });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ searching: true });
  });

  it('GET /auto-scan risponde con lo stato della ricerca automatica', async () => {
    const app = testApp(
      fakeDeps({
        autoScan: {
          ...fakeDeps().autoScan,
          status: async () => ({
            enabled: true,
            ranAt: '2026-12-20T23:03:00.000Z',
            succeededAt: '2026-12-20T23:03:00.000Z',
            queued: 2,
            errors: ['Categoria Discount non letta'],
            attempts: 1,
            added: { ranAt: '2026-12-21T09:32:00.000Z', queued: 6, errors: [] },
          }),
        },
      }),
    );
    const res = await app.request('/auto-scan');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      enabled: true,
      ranAt: '2026-12-20T23:03:00.000Z',
      queued: 2,
      errors: ['Categoria Discount non letta'],
      added: { ranAt: '2026-12-21T09:32:00.000Z', queued: 6, errors: [] },
    });
  });

  it('POST /flyers risponde con i volantini della località, lo stato della coda e il livello', async () => {
    const asked: unknown[] = [];
    const app = testApp(
      fakeDeps({
        flyers: {
          ...fakeDeps().flyers,
          listForPlace: async (key, retailers) => {
            asked.push([key, retailers]);
            return { scannedAt: null, flyers: [saved] };
          },
        },
        queue: {
          ...fakeQueue(),
          state: () => ({ state: 'stopped', reason: 'Ollama spento' }),
          level: async () => 'low',
          activity: async () => ({
            reading: { retailerName: 'PENNY', title: null, pagesRead: 1, pagesTotal: null },
            waiting: 4,
          }),
        },
      }),
    );
    const res = await post(app, '/flyers', { place, retailers: [conad] });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      scannedAt: null,
      flyers: [saved],
      queue: { state: 'stopped', reason: 'Ollama spento' },
      level: 'low',
      searching: false,
      activity: {
        reading: { retailerName: 'PENNY', title: null, pagesRead: 1, pagesTotal: null },
        waiting: 4,
      },
    });
    expect(asked).toEqual([['44.063,12.565', [conad]]]);
  });

  it('POST /flyers/download mette in coda gli id → 204', async () => {
    const calls: unknown[] = [];
    const app = testApp(fakeDeps({ queue: fakeQueue(calls) }));
    const res = await post(app, '/flyers/download', { ids: [id] });
    expect(res.status).toBe(204);
    expect(calls).toEqual([['enqueue', [id]]]);
  });

  it('POST /flyers/download con id non uuid o lista vuota → 400', async () => {
    const calls: unknown[] = [];
    const app = testApp(fakeDeps({ queue: fakeQueue(calls) }));
    expect((await post(app, '/flyers/download', { ids: ['x'] })).status).toBe(400);
    expect((await post(app, '/flyers/download', { ids: [] })).status).toBe(400);
    expect(calls).toEqual([]);
  });

  it('POST /flyers/cancel → 204 e annulla quel volantino', async () => {
    const calls: unknown[] = [];
    const app = testApp(fakeDeps({ queue: fakeQueue(calls) }));
    const res = await post(app, '/flyers/cancel', { id });
    expect(res.status).toBe(204);
    expect(calls).toEqual([['cancel', id]]);
  });

  it('POST /queue/resume → 204', async () => {
    const calls: unknown[] = [];
    const app = testApp(fakeDeps({ queue: fakeQueue(calls) }));
    const res = await post(app, '/queue/resume', '');
    expect(res.status).toBe(204);
    expect(calls).toEqual([['resume']]);
  });

  it('PUT /queue/level salva il livello → 204; un livello sconosciuto → 400', async () => {
    const calls: unknown[] = [];
    const app = testApp(fakeDeps({ queue: fakeQueue(calls) }));
    expect((await post(app, '/queue/level', { level: 'high' }, {}, 'PUT')).status).toBe(204);
    expect((await post(app, '/queue/level', { level: 'turbo' }, {}, 'PUT')).status).toBe(400);
    expect(calls).toEqual([['setLevel', 'high']]);
  });

  it('POST /search risponde JSON con i volantini e i non scaricati', async () => {
    const asked: unknown[] = [];
    const result = {
      flyers: [
        {
          ...conad,
          products: [{ name: 'Latte', imageUrl: null, price: 1.2, query: 'latte', page: 3 }],
        },
      ],
      notDownloaded: 2,
    };
    const app = testApp(
      fakeDeps({
        flyers: {
          ...fakeDeps().flyers,
          search: async (key, retailers, products) => {
            asked.push([key, retailers, products]);
            return result;
          },
        },
      }),
    );
    const res = await post(app, '/search', {
      place,
      retailers: [conad],
      products: [{ name: 'latte' }],
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(result);
    expect(asked).toEqual([['44.063,12.565', [conad], [{ name: 'latte' }]]]);
  });

  it('JSON malformato → 400 con un messaggio corto, senza stack', async () => {
    const app = testApp(fakeDeps());
    for (const path of ['/scan', '/flyers', '/search']) {
      const res = await post(app, path, '{oops');
      expect(res.status).toBe(400);
      const text = await res.text();
      expect(JSON.parse(text)).toHaveProperty('message');
      expect(text).not.toContain(' at ');
    }
  });

  it('GET /queue/level risponde con il livello', async () => {
    const app = testApp(fakeDeps({ queue: fakeQueue() }));
    const res = await app.request('/queue/level');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ level: 'medium' });
  });

  it('GET /queue/groceries risponde con la spunta', async () => {
    const app = testApp(fakeDeps({ queue: { ...fakeQueue(), onlyGroceries: async () => false } }));
    const res = await app.request('/queue/groceries');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ onlyGroceries: false });
  });

  it('PUT /queue/groceries salva la spunta → 204; un corpo non valido → 400', async () => {
    const calls: unknown[] = [];
    const app = testApp(fakeDeps({ queue: fakeQueue(calls) }));
    expect((await post(app, '/queue/groceries', { onlyGroceries: false }, {}, 'PUT')).status).toBe(
      204,
    );
    expect((await post(app, '/queue/groceries', { onlyGroceries: 'no' }, {}, 'PUT')).status).toBe(
      400,
    );
    expect((await post(app, '/queue/groceries', {}, {}, 'PUT')).status).toBe(400);
    expect(calls).toEqual([['setOnlyGroceries', false]]);
  });

  it('POST /flyers/read-all → 204 e chiama readAll con quell id', async () => {
    const calls: unknown[] = [];
    const app = testApp(fakeDeps({ queue: fakeQueue(calls) }));
    expect((await post(app, '/flyers/read-all', { id })).status).toBe(204);
    expect((await post(app, '/flyers/read-all', { id: 'x' })).status).toBe(400);
    expect(calls).toEqual([['readAll', id]]);
  });

  it('PUT /queue/groceries e POST /flyers/read-all mandati da un altro sito → 403', async () => {
    const calls: unknown[] = [];
    const app = testApp(fakeDeps({ queue: fakeQueue(calls) }));
    const cross = { 'sec-fetch-site': 'cross-site' };
    expect(
      (await post(app, '/queue/groceries', { onlyGroceries: false }, cross, 'PUT')).status,
    ).toBe(403);
    expect((await post(app, '/flyers/read-all', { id }, cross)).status).toBe(403);
    expect(calls).toEqual([]);
  });

  it('/scan, /flyers/download, /queue/level e /search mandati da un altro sito → 403', async () => {
    const app = testApp(fakeDeps({ queue: fakeQueue() }));
    const cross = { 'sec-fetch-site': 'cross-site' };
    expect((await post(app, '/scan', { place, retailers: [] }, cross)).status).toBe(403);
    expect((await post(app, '/flyers/download', { ids: [id] }, cross)).status).toBe(403);
    expect((await post(app, '/queue/level', { level: 'low' }, cross, 'PUT')).status).toBe(403);
    expect((await post(app, '/search', { place, retailers: [], products: [] }, cross)).status).toBe(
      403,
    );
  });

  it('/search/cancel non esiste più → 404', async () => {
    const app = testApp(fakeDeps());
    expect((await post(app, '/search/cancel', {})).status).toBe(404);
  });
});
