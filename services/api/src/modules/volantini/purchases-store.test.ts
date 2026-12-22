// Gli acquisti su un Postgres vero (database di test): chiusura, elenco, correzioni.
import { OpenAPIHono } from '@hono/zod-openapi';
import type { NewPurchase, Purchase, ShoppingItem } from '@rc/dc/model';
import { expect, it } from 'vitest';

import type { UserContext } from '../../lib/user.ts';
import { describeWithTestDb, newTestUser, testDb } from '../../test/db.ts';
import { closeShopping, deletePurchase, listPurchases, updatePurchase } from './purchases-store.ts';
import { volantiniRouter } from './router.ts';
import { fakeDeps } from './test-app.ts';
import { isEmpty, loadState } from './user-data.ts';

const purchase = (id: string, over: Partial<NewPurchase> = {}): NewPurchase => ({
  id,
  day: '2026-12-20',
  retailerSlug: 'conad',
  retailerName: 'Conad',
  flyerTitle: 'Buone Feste',
  flyerUrl: 'https://dc/volantino/1',
  flyerImage: null,
  page: 12,
  productName: 'Latte intero 1 l',
  productImage: null,
  query: 'latte',
  flyerPrice: 1.19,
  paidPrice: 1.1,
  quantity: 2,
  validUntil: '2026-12-24',
  ...over,
});

const PANE: ShoppingItem = {
  productName: 'Pane',
  productImage: null,
  price: 0.5,
  flyerName: 'Conad',
  flyerUrl: 'https://dc/volantino/1',
  validUntil: '2026-12-24',
  addedAt: 1_800_000_000_000,
  purchased: false,
  quantity: 1,
};

/** Senza `recordedAt`, che mette il server. */
const asSaved = ({ recordedAt: _, ...rest }: Purchase): NewPurchase => rest;

describeWithTestDb('volantini: acquisti', () => {
  it('chiude una spesa: acquisti salvati e lista riscritta insieme', async () => {
    const db = testDb();
    const user = await newTestUser(db);
    await closeShopping(db, user, [purchase('a')], [PANE]);
    expect((await listPurchases(db, user)).map(asSaved)).toEqual([purchase('a')]);
    expect((await loadState(db, user)).shoppingList).toEqual([PANE]);
  });

  it('lo stesso acquisto mandato due volte resta uno', async () => {
    const db = testDb();
    const user = await newTestUser(db);
    await closeShopping(db, user, [purchase('a')], []);
    await closeShopping(db, user, [purchase('a')], []);
    expect(await listPurchases(db, user)).toHaveLength(1);
  });

  it('rimandata con valori corretti, la stessa chiusura li aggiorna', async () => {
    const db = testDb();
    const user = await newTestUser(db);
    await closeShopping(db, user, [purchase('a')], []);
    await closeShopping(db, user, [purchase('a', { paidPrice: 0.75, quantity: 3 })], []);
    const [saved] = await listPurchases(db, user);
    expect(saved).toMatchObject({ id: 'a', paidPrice: 0.75, quantity: 3 });
  });

  it('elenca dal giorno più recente', async () => {
    const db = testDb();
    const user = await newTestUser(db);
    await closeShopping(
      db,
      user,
      [purchase('vecchio', { day: '2026-12-01' }), purchase('nuovo', { day: '2026-12-20' })],
      [],
    );
    expect((await listPurchases(db, user)).map((p) => p.id)).toEqual(['nuovo', 'vecchio']);
  });

  it('gli acquisti di una stessa chiusura tengono sempre lo stesso ordine', async () => {
    const db = testDb();
    const user = await newTestUser(db);
    // Stesso giorno e stessa registrazione: senza uno spareggio l'ordine lo sceglie Postgres.
    await closeShopping(db, user, [purchase('c'), purchase('a'), purchase('b')], []);
    expect((await listPurchases(db, user)).map((p) => p.id)).toEqual(['a', 'b', 'c']);
  });

  it("corregge solo i campi dati e restituisce l'acquisto", async () => {
    const db = testDb();
    const user = await newTestUser(db);
    await closeShopping(db, user, [purchase('a')], []);
    const fixed = await updatePurchase(db, user, 'a', { paidPrice: 0.99 });
    expect(fixed && asSaved(fixed)).toEqual(purchase('a', { paidPrice: 0.99 }));
    expect((await listPurchases(db, user))[0]?.paidPrice).toBe(0.99);
  });

  it('correggere o cancellare un acquisto che non c’è', async () => {
    const db = testDb();
    const user = await newTestUser(db);
    expect(await updatePurchase(db, user, 'nessuno', { quantity: 1 })).toBeNull();
    expect(await deletePurchase(db, user, 'nessuno')).toBe(false);
  });

  it('gli acquisti di un utente non si vedono né si toccano da un altro', async () => {
    const db = testDb();
    const alice = await newTestUser(db);
    const bob = await newTestUser(db);
    await closeShopping(db, alice, [purchase('a')], []);
    expect(await listPurchases(db, bob)).toEqual([]);
    expect(await deletePurchase(db, bob, 'a')).toBe(false);
    expect(await listPurchases(db, alice)).toHaveLength(1);
  });

  it('con un acquisto Volantini non è vuoto', async () => {
    const db = testDb();
    const user = await newTestUser(db);
    expect(await isEmpty(db, user)).toBe(true);
    await closeShopping(db, user, [purchase('a')], []);
    expect(await isEmpty(db, user)).toBe(false);
  });

  it('le route: elenco, chiusura, correzione e cancellazione', async () => {
    const db = testDb();
    const user = await newTestUser(db);
    const app = new OpenAPIHono<UserContext>();
    app.use('*', async (c, next) => {
      c.set('userId', user);
      await next();
    });
    app.route(
      '/',
      volantiniRouter(
        () => fakeDeps(),
        () => db,
      ),
    );
    const call = (method: string, path: string, body?: unknown) =>
      app.request(path, {
        method,
        headers: { 'content-type': 'application/json' },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      });

    const closed = await call('POST', '/purchases/close', {
      purchases: [purchase('a')],
      shoppingList: [PANE],
    });
    expect(closed.status).toBe(204);
    const list = (await (await call('GET', '/purchases')).json()) as { purchases: Purchase[] };
    expect(list.purchases.map(asSaved)).toEqual([purchase('a')]);

    const patched = await call('PATCH', '/purchases/a', { quantity: 0.5, day: '2026-12-19' });
    expect(patched.status).toBe(200);
    expect(asSaved((await patched.json()) as Purchase)).toEqual(
      purchase('a', { quantity: 0.5, day: '2026-12-19' }),
    );
    expect((await call('PATCH', '/purchases/x', { quantity: 1 })).status).toBe(404);

    expect((await call('DELETE', '/purchases/a')).status).toBe(204);
    expect((await call('DELETE', '/purchases/a')).status).toBe(404);
  });
});
