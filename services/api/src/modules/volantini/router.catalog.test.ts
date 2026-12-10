import type { Retailer } from '@rc/dc/model';
import { describe, expect, it } from 'vitest';

import { fakeDeps, testApp } from './test-app.ts';

const retailer: Retailer = {
  name: 'Conad',
  slug: 'conad',
  imageUrl: 'https://example.test/conad.png',
  category: { name: 'Iper e super', url: 'https://www.doveconviene.it/iper-e-super' },
  kind: 'store',
};

describe('insegne e località', () => {
  it('GET /retailers restituisce l’elenco', async () => {
    const app = testApp(
      fakeDeps({ catalog: { ...fakeDeps().catalog, getCatalog: async () => [retailer] } }),
    );
    const res = await app.request('/retailers');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual([retailer]);
  });

  it('GET /retailers/status e POST /retailers/update restituiscono lo stato', async () => {
    const app = testApp(fakeDeps());
    expect(
      ((await (await app.request('/retailers/status')).json()) as { building: boolean }).building,
    ).toBe(false);
    const res = await app.request('/retailers/update', { method: 'POST' });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { building: boolean }).building).toBe(true);
  });

  it('POST /retailers/update da un altro sito: 403', async () => {
    const app = testApp(fakeDeps());
    const res = await app.request('/retailers/update', {
      method: 'POST',
      headers: { 'sec-fetch-site': 'cross-site' },
    });
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ code: 403, message: 'Richiesta da un altro sito' });
  });

  it('GET /places/reverse senza lat/lng numerici: 400', async () => {
    const app = testApp(fakeDeps());
    expect((await app.request('/places/reverse?lat=x&lng=12')).status).toBe(400);
    expect((await app.request('/places/reverse')).status).toBe(400);
  });

  it('GET /places/reverse: 200 con la località, 404 senza', async () => {
    const place = { name: 'Rimini', zip: null, lat: 44, lng: 12 };
    const found = testApp(fakeDeps({ reversePlace: async () => place }));
    expect(await (await found.request('/places/reverse?lat=44&lng=12')).json()).toEqual(place);
    const none = testApp(fakeDeps());
    expect((await none.request('/places/reverse?lat=44&lng=12')).status).toBe(404);
  });

  it('GET /places: 200 con i suggerimenti, 502 se Photon fallisce', async () => {
    const suggestion = { name: 'Rimini', zip: null, lat: 44, lng: 12, label: 'Rimini, Italia' };
    const ok = testApp(fakeDeps({ searchPlaces: async () => [suggestion] }));
    expect(await (await ok.request('/places?q=rim')).json()).toEqual([suggestion]);
    const failing = testApp(
      fakeDeps({
        searchPlaces: async () => {
          throw new Error('photon giù');
        },
      }),
    );
    expect((await failing.request('/places?q=rim')).status).toBe(502);
  });
});
