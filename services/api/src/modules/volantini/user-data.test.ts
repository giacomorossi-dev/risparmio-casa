// Preset, impostazioni e lista della spesa su un Postgres vero (database di test).
import { OpenAPIHono } from '@hono/zod-openapi';
import type { Preset, ProductCategories, ProductCategory, ShoppingItem } from '@rc/dc/model';
import { beforeAll, expect, it } from 'vitest';

import type { UserContext } from '../../lib/user.ts';
import { describeWithTestDb, newTestUser, testDb } from '../../test/db.ts';
import { volantiniRouter } from './router.ts';
import { fakeDeps } from './test-app.ts';
import { isEmpty, saveCategories, savePresets, saveSettings } from './user-data.ts';

const place = { name: 'Rimini', zip: '47921', lat: 44.06, lng: 12.57 };

const preset = (id: string, createdAt: number): Preset => ({
  id,
  name: `Preset ${id}`,
  retailers: ['conad', 'lidl'],
  products: [
    { name: 'latte', maxPrice: 1.5 },
    { name: 'pane' },
    { name: 'pizza', expression: 'pizza or regina -buitoni' },
  ],
  createdAt,
  updatedAt: createdAt + 1000,
});

const cat = (id: string, name: string): ProductCategory => ({
  id,
  name,
  icon: 'carrot',
  color: 'menta',
});

const categories: ProductCategories = {
  list: [
    cat('c1', 'Alimenti'),
    { id: 'c2', name: 'Pulizia casa', icon: 'spray-can', color: 'lavanda' },
  ],
  byProduct: { latte: 'c1', 'pril piatti': 'c2' },
};

const item = (n: number, full: boolean): ShoppingItem => ({
  productName: `Prodotto ${n}`,
  productImage: full ? `https://img/${n}.png` : null,
  price: full ? n + 0.5 : null,
  flyerName: 'Conad',
  flyerUrl: `https://dc/volantino/${n}`,
  validUntil: full ? '2026-12-31' : null,
  ...(full && {
    retailerSlug: 'conad',
    flyerTitle: 'BIS',
    flyerImage: 'https://img/cover.png',
    query: 'latte',
  }),
  addedAt: 1_800_000_000_000 + n,
  purchased: n % 2 === 0,
  quantity: 1,
});

describeWithTestDb('volantini: dati dell’utente', () => {
  let alice = '';
  let bob = '';

  const app = new OpenAPIHono<UserContext>();
  app.use('*', async (c, next) => {
    c.set('userId', c.req.header('x-test-user') ?? '');
    await next();
  });
  app.route(
    '/',
    volantiniRouter(
      // Cambiare le insegne dei preset tocca coda e ricerca automatica: qui non contano.
      () =>
        fakeDeps({
          queue: { ...fakeDeps().queue, dequeueRetailers: async () => {} },
          autoScan: { ...fakeDeps().autoScan, retailersAdded: async () => {} },
        }),
      () => testDb(),
    ),
  );

  const call = (user: string, method: string, path: string, body?: unknown) =>
    app.request(path, {
      method,
      headers: { 'x-test-user': user, 'content-type': 'application/json' },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
  const state = async (user: string) => (await call(user, 'GET', '/state')).json();

  beforeAll(async () => {
    alice = await newTestUser(testDb());
    bob = await newTestUser(testDb());
  });

  it('un utente nuovo ha uno stato vuoto', async () => {
    const res = await call(await newTestUser(testDb()), 'GET', '/state');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      presets: [],
      activePresetId: null,
      place: null,
      shoppingList: [],
      categories: { list: [], byProduct: {} },
    });
  });

  it('preset, impostazioni e lista salvati si rileggono uguali', async () => {
    const user = await newTestUser(testDb());
    const presets = [preset('a', 1_700_000_000_000), preset('b', 1_700_000_100_000)];
    const items = [item(1, true), item(2, false)];
    expect((await call(user, 'PUT', '/presets', { presets })).status).toBe(204);
    expect((await call(user, 'PUT', '/settings', { activePresetId: 'b', place })).status).toBe(204);
    expect((await call(user, 'PUT', '/shopping-list', { items })).status).toBe(204);
    expect(await state(user)).toEqual({
      presets,
      activePresetId: 'b',
      place,
      shoppingList: items,
      categories: { list: [], byProduct: {} },
    });
  });

  it('il numero di pagina di un prodotto in lista si salva e si rilegge; senza, resta senza', async () => {
    const user = await newTestUser(testDb());
    const items = [{ ...item(1, false), page: 7 }, item(2, false)];
    await call(user, 'PUT', '/shopping-list', { items });
    const { shoppingList } = (await state(user)) as { shoppingList: ShoppingItem[] };
    expect(shoppingList).toEqual(items);
    expect(shoppingList[0]?.page).toBe(7);
    expect('page' in (shoppingList[1] ?? {})).toBe(false);
  });

  it('la quantità di una voce si salva e si rilegge; senza, vale 1', async () => {
    const user = await newTestUser(testDb());
    const { quantity: _, ...withoutQuantity } = item(2, false);
    const items = [{ ...item(1, false), quantity: 2.5 }, withoutQuantity];
    expect((await call(user, 'PUT', '/shopping-list', { items })).status).toBe(204);
    const { shoppingList } = (await state(user)) as { shoppingList: ShoppingItem[] };
    expect(shoppingList.map((i) => i.quantity)).toEqual([2.5, 1]);
  });

  it('una quantità oltre il massimo o zero non si salva', async () => {
    const user = await newTestUser(testDb());
    for (const quantity of [10_001, 0]) {
      const items = [{ ...item(1, false), quantity }];
      expect((await call(user, 'PUT', '/shopping-list', { items })).status).toBe(400);
    }
  });

  it("l'ordine della lista resta quello salvato", async () => {
    const user = await newTestUser(testDb());
    const items = [item(3, true), item(1, true), item(2, true)];
    await call(user, 'PUT', '/shopping-list', { items });
    const { shoppingList } = (await state(user)) as { shoppingList: ShoppingItem[] };
    expect(shoppingList.map((i) => i.productName)).toEqual([
      'Prodotto 3',
      'Prodotto 1',
      'Prodotto 2',
    ]);
  });

  it("savePresets dice quali insegne entrano ed escono dall'unione dei preset", async () => {
    const user = await newTestUser(testDb());
    const with_ = (id: string, retailers: string[]) => ({ ...preset(id, 1), retailers });
    expect(await savePresets(testDb(), user, [with_('a', ['lidl', 'conad'])])).toEqual({
      added: ['conad', 'lidl'],
      removed: [],
    });
    // Conad esce da "a" ma resta in "b": né entra né esce.
    expect(
      await savePresets(testDb(), user, [with_('a', ['lidl']), with_('b', ['conad', 'coop'])]),
    ).toEqual({ added: ['coop'], removed: [] });
    expect(await savePresets(testDb(), user, [with_('b', ['coop'])])).toEqual({
      added: [],
      removed: ['conad', 'lidl'],
    });
  });

  it('salvare di nuovo sostituisce, non aggiunge', async () => {
    const user = await newTestUser(testDb());
    await call(user, 'PUT', '/presets', { presets: [preset('a', 1), preset('b', 2)] });
    await call(user, 'PUT', '/presets', { presets: [preset('c', 3)] });
    await call(user, 'PUT', '/shopping-list', { items: [item(1, true), item(2, true)] });
    await call(user, 'PUT', '/shopping-list', { items: [item(9, true)] });
    const s = (await state(user)) as { presets: Preset[]; shoppingList: ShoppingItem[] };
    expect(s.presets.map((p) => p.id)).toEqual(['c']);
    expect(s.shoppingList.map((i) => i.productName)).toEqual(['Prodotto 9']);
  });

  it("i dati di un utente non si vedono dall'altro", async () => {
    await call(alice, 'PUT', '/presets', { presets: [preset('a', 1)] });
    await call(alice, 'PUT', '/settings', { activePresetId: 'a', place });
    await call(alice, 'PUT', '/shopping-list', { items: [item(1, true)] });
    expect(await state(bob)).toEqual({
      presets: [],
      activePresetId: null,
      place: null,
      shoppingList: [],
      categories: { list: [], byProduct: {} },
    });
    expect(((await state(alice)) as { presets: unknown[] }).presets).toHaveLength(1);
  });

  it('due salvataggi contemporanei dello stesso utente non falliscono', async () => {
    const user = await newTestUser(testDb());
    const presetsA = [preset('a', 1), preset('b', 2), preset('c', 3)];
    const presetsB = [preset('b', 4), preset('d', 5)];
    const itemsA = [item(1, true), item(2, true), item(3, true)];
    const itemsB = [item(7, true), item(8, true)];
    for (let round = 0; round < 5; round++) {
      const results = await Promise.all([
        call(user, 'PUT', '/presets', { presets: presetsA }),
        call(user, 'PUT', '/presets', { presets: presetsB }),
        call(user, 'PUT', '/shopping-list', { items: itemsA }),
        call(user, 'PUT', '/shopping-list', { items: itemsB }),
      ]);
      expect(results.map((r) => r.status)).toEqual([204, 204, 204, 204]);
      const s = (await state(user)) as { presets: Preset[]; shoppingList: ShoppingItem[] };
      expect([presetsA, presetsB]).toContainEqual(s.presets);
      expect([itemsA, itemsB]).toContainEqual(s.shoppingList);
    }
  });

  it('rifiuta un preset senza id', async () => {
    const { id: _id, ...noId } = preset('a', 1);
    const res = await call(alice, 'PUT', '/presets', { presets: [noId] });
    expect(res.status).toBe(400);
  });

  it('rifiuta preset con lo stesso id', async () => {
    const res = await call(alice, 'PUT', '/presets', {
      presets: [preset('a', 1), preset('a', 2)],
    });
    expect(res.status).toBe(400);
  });

  it('isEmpty: vero solo senza preset, lista e località', async () => {
    const db = testDb();
    const user = await newTestUser(db);
    expect(await isEmpty(db, user)).toBe(true);

    await saveSettings(db, user, { activePresetId: null, place: null });
    expect(await isEmpty(db, user)).toBe(true);

    await call(user, 'PUT', '/presets', { presets: [preset('a', 1)] });
    expect(await isEmpty(db, user)).toBe(false);
    await call(user, 'PUT', '/presets', { presets: [] });
    expect(await isEmpty(db, user)).toBe(true);

    await call(user, 'PUT', '/shopping-list', { items: [item(1, false)] });
    expect(await isEmpty(db, user)).toBe(false);
    await call(user, 'PUT', '/shopping-list', { items: [] });
    expect(await isEmpty(db, user)).toBe(true);

    await saveSettings(db, user, { activePresetId: null, place });
    expect(await isEmpty(db, user)).toBe(false);
  });

  it("isEmpty: le categorie non contano, l'importazione non le tocca", async () => {
    const db = testDb();
    const user = await newTestUser(db);
    await saveCategories(db, user, categories);
    expect(await isEmpty(db, user)).toBe(true);
  });

  it('le categorie salvate si rileggono uguali; salvare di nuovo sostituisce', async () => {
    const user = await newTestUser(testDb());
    expect((await call(user, 'PUT', '/categories', categories)).status).toBe(204);
    expect(((await state(user)) as { categories: unknown }).categories).toEqual(categories);
    const after: ProductCategories = { list: [cat('c2', 'Bevande')], byProduct: {} };
    expect((await call(user, 'PUT', '/categories', after)).status).toBe(204);
    expect(((await state(user)) as { categories: unknown }).categories).toEqual(after);
  });

  const many = Array.from({ length: 26 }, (_, i) => cat(`c${i}`, `Categoria ${i}`));
  it.each([
    ['id doppi', { list: [cat('c1', 'Alimenti'), cat('c1', 'Bevande')], byProduct: {} }],
    [
      'nomi uguali senza accenti',
      { list: [cat('c1', 'Pulizia'), cat('c2', 'pulìzia')], byProduct: {} },
    ],
    ['icona sconosciuta', { list: [{ ...cat('c1', 'Alimenti'), icon: 'razzo' }], byProduct: {} }],
    ['colore sconosciuto', { list: [{ ...cat('c1', 'Alimenti'), color: 'nero' }], byProduct: {} }],
    ['nome vuoto', { list: [cat('c1', '  ')], byProduct: {} }],
    ['nome di 41 caratteri', { list: [cat('c1', 'a'.repeat(41))], byProduct: {} }],
    ['26 categorie', { list: many, byProduct: {} }],
    [
      'assegnazione a un id che non c’è',
      { list: [cat('c1', 'Alimenti')], byProduct: { latte: 'c9' } },
    ],
  ])('PUT /categories rifiuta: %s', async (_why, body) => {
    expect((await call(alice, 'PUT', '/categories', body)).status).toBe(400);
  });
});
