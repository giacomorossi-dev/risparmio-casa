// Importazione dei dati di dove-conviene: anteprima e import su un Postgres vero (database di test).
import { OpenAPIHono } from '@hono/zod-openapi';
import type { Retailer } from '@rc/dc/model';
import { HTTPException } from 'hono/http-exception';
import { expect, it } from 'vitest';

import type { UserContext } from '../../lib/user.ts';
import { describeWithTestDb, newTestUser, testDb } from '../../test/db.ts';
import type { VolantiniDeps } from './deps.ts';
import { volantiniRouter } from './router.ts';
import { fakeDeps } from './test-app.ts';

const conad = { name: 'Conad', slug: 'conad' } as Retailer;

// Come li scrive il localStorage di dove-conviene: ogni valore è una stringa JSON.
const place = { name: 'Rimini', zip: '47921', lat: 44.06, lng: 12.57 };
const current = (id: string, name: string, createdAt: number) => ({
  id,
  name,
  retailers: ['conad', 'lidl'],
  products: [{ name: 'latte', maxPrice: 1.5 }, { name: 'pane' }],
  createdAt,
  updatedAt: createdAt + 1,
});
const legacy = {
  id: 'p3',
  name: 'Vecchio',
  flyers: [{ name: 'Conad' }, { name: 'Sconosciuta' }],
  products: [{ name: 'uova' }],
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_001,
};
const item = (n: number) => ({
  productName: `Prodotto ${n}`,
  productImage: null,
  price: n,
  flyerName: 'Conad',
  flyerUrl: `https://dc/volantino/${n}`,
  validUntil: null,
  addedAt: 1_800_000_000_000 + n,
  purchased: false,
});

const paste = (presets: unknown[], withRest = true) =>
  JSON.stringify({
    'dove-conviene:presets': JSON.stringify(presets),
    ...(withRest && {
      'dove-conviene:active-preset': 'p2',
      'dove-conviene:shopping-list': JSON.stringify([item(1), item(2), item(3)]),
      'dove-conviene:place': JSON.stringify(place),
    }),
  });

const twoPresets = paste([
  current('p1', 'Settimana', 1_800_000_000_000),
  current('p2', 'Weekend', 1_800_000_100_000),
]);
const withLegacy = paste([current('p1', 'Settimana', 1_800_000_000_000), legacy]);

describeWithTestDb('volantini: importazione da dove-conviene', () => {
  const build = (deps: Partial<VolantiniDeps> = {}) => {
    const app = new OpenAPIHono<UserContext>();
    app.onError((err, c) =>
      err instanceof HTTPException
        ? c.json({ code: err.status, message: err.message }, err.status)
        : c.json({ code: 500, message: 'Errore interno del server' }, 500),
    );
    app.use('*', async (c, next) => {
      c.set('userId', c.req.header('x-test-user') ?? '');
      await next();
    });
    app.route(
      '/',
      volantiniRouter(
        // Salvare preset con insegne nuove avvisa la ricerca automatica: qui non conta.
        () =>
          fakeDeps({
            autoScan: { ...fakeDeps().autoScan, retailersAdded: async () => {} },
            ...deps,
          }),
        () => testDb(),
      ),
    );
    return (user: string, method: string, path: string, body?: unknown) =>
      app.request(path, {
        method,
        headers: { 'x-test-user': user, 'content-type': 'application/json' },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      });
  };
  const withConad = build({
    catalog: { ...fakeDeps().catalog, getCatalog: async () => [conad] },
  });
  const noCatalog = build();

  it('anteprima: conta preset, lista e località senza salvare niente', async () => {
    const user = await newTestUser(testDb());
    const res = await withConad(user, 'POST', '/import/preview', { text: twoPresets });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      presets: [
        { name: 'Settimana', retailers: 2, products: 2 },
        { name: 'Weekend', retailers: 2, products: 2 },
      ],
      activePreset: 'Weekend',
      shoppingItems: 3,
      place: 'Rimini - 47921',
      unresolved: [],
      canImport: true,
      reason: null,
    });
    expect(await (await withConad(user, 'GET', '/state')).json()).toEqual({
      presets: [],
      activePresetId: null,
      place: null,
      shoppingList: [],
      categories: { list: [], byProduct: {} },
    });
  });

  it('importa tutto e Volantini mostra gli stessi dati', async () => {
    const user = await newTestUser(testDb());
    const res = await withConad(user, 'POST', '/import', { text: twoPresets });
    expect(res.status).toBe(201);
    expect(((await res.json()) as { canImport: boolean }).canImport).toBe(true);
    const state = (await (await withConad(user, 'GET', '/state')).json()) as {
      presets: { id: string; name: string }[];
      activePresetId: string;
      place: unknown;
      shoppingList: { productName: string }[];
    };
    expect(state.presets.map((p) => p.id)).toEqual(['p1', 'p2']);
    expect(state.activePresetId).toBe('p2');
    expect(state.shoppingList.map((i) => i.productName)).toEqual([
      'Prodotto 1',
      'Prodotto 2',
      'Prodotto 3',
    ]);
    expect(state.place).toEqual(place);
  });

  it('non importa in un Volantini che ha già dei dati', async () => {
    const user = await newTestUser(testDb());
    const put = await withConad(user, 'PUT', '/presets', {
      presets: [current('x', 'Mio', 1_800_000_000_000)],
    });
    expect(put.status).toBe(204);
    const reason = 'Volantini ha già dei dati: si importa solo in un Volantini vuoto.';
    const preview = (await (
      await withConad(user, 'POST', '/import/preview', { text: twoPresets })
    ).json()) as { canImport: boolean; reason: string };
    expect(preview).toMatchObject({ canImport: false, reason });
    const res = await withConad(user, 'POST', '/import', { text: twoPresets });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ code: 409, message: reason });
    const state = (await (await withConad(user, 'GET', '/state')).json()) as {
      presets: { id: string }[];
    };
    expect(state.presets.map((p) => p.id)).toEqual(['x']);
  });

  it('preset vecchi con elenco insegne vuoto: prima le insegne', async () => {
    const user = await newTestUser(testDb());
    const body = { text: withLegacy };
    const preview = (await (await noCatalog(user, 'POST', '/import/preview', body)).json()) as {
      canImport: boolean;
      reason: string;
    };
    expect(preview.canImport).toBe(false);
    expect(preview.reason).toBe(
      "Carica prima l'elenco insegne (bun run volantini:insegne): i preset vecchi nominano le insegne per nome.",
    );
    expect((await noCatalog(user, 'POST', '/import', body)).status).toBe(409);
    expect(
      ((await (await noCatalog(user, 'GET', '/state')).json()) as { presets: unknown[] }).presets,
    ).toEqual([]);
  });

  it('dice quali insegne vecchie andranno perse', async () => {
    const user = await newTestUser(testDb());
    const res = await withConad(user, 'POST', '/import/preview', { text: withLegacy });
    expect(await res.json()).toMatchObject({
      unresolved: [{ preset: 'Vecchio', names: ['Sconosciuta'] }],
      canImport: true,
      reason: null,
    });
    const imported = await withConad(user, 'POST', '/import', { text: withLegacy });
    expect(imported.status).toBe(201);
    const state = (await (await withConad(user, 'GET', '/state')).json()) as {
      presets: { name: string; retailers: string[] }[];
    };
    expect(state.presets.find((p) => p.name === 'Vecchio')?.retailers).toEqual(['conad']);
  });

  it.each(['ciao', '{"a":"b"}', '[1]'])(
    'testo illeggibile o senza chiavi: 400 (%s)',
    async (text) => {
      const user = await newTestUser(testDb());
      for (const path of ['/import/preview', '/import']) {
        const res = await withConad(user, 'POST', path, { text });
        expect(res.status).toBe(400);
        expect(await res.json()).toEqual({
          code: 400,
          message: 'Non riconosco questi dati: incolla quello che ha copiato il comando',
        });
      }
      expect(await (await withConad(user, 'GET', '/state')).json()).toMatchObject({ presets: [] });
    },
  );
});
