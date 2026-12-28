// Test d'integrazione dell'API Dispensa sul DB di test (TEST_DATABASE_URL, vedi
// vitest.config.ts); senza si saltano.
import { randomUUID } from 'node:crypto';
import { OpenAPIHono } from '@hono/zod-openapi';
import { users } from '@rc/db';
import { inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { UserContext } from '../../lib/user.ts';
import { describeWithTestDb, testDb } from '../../test/db.ts';
import { dispensaRouter } from './router.ts';

type Product = Record<string, unknown> & { id: string; name: string };

describeWithTestDb('dispensa: prodotti, sezioni e negozi', () => {
  // Due utenti oltre a quello locale: il test controlla che non si vedano a vicenda.
  let alice = '';
  let bob = '';

  // Al posto di localUser(): l'utente arriva da un header, così il test ne usa due.
  const app = new OpenAPIHono<UserContext>();
  app.use('*', async (c, next) => {
    c.set('userId', c.req.header('x-test-user') ?? '');
    await next();
  });
  app.route('/', dispensaRouter());

  const call = (user: string, method: string, path: string, body?: unknown) =>
    app.request(path, {
      method,
      headers: { 'x-test-user': user, 'content-type': 'application/json' },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });

  const created = async <T = Product>(res: Response | Promise<Response>) => {
    const r = await res;
    expect(r.status).toBe(201);
    return (await r.json()) as T;
  };

  const list = async (user: string) =>
    (await (await call(user, 'GET', '/products')).json()) as Product[];

  const ids = {} as Record<'aliceSection' | 'aliceStore' | 'bobSection' | 'bobStore', string>;

  beforeAll(async () => {
    const rows = await testDb()
      .insert(users)
      .values([
        { email: `alice-${randomUUID()}@test.local` },
        { email: `bob-${randomUUID()}@test.local` },
      ])
      .returning();
    alice = rows[0]?.id ?? '';
    bob = rows[1]?.id ?? '';

    ids.aliceSection = (await created(call(alice, 'POST', '/sections', { name: 'Cucina' }))).id;
    ids.aliceStore = (await created(call(alice, 'POST', '/stores', { name: 'Coop' }))).id;
    ids.bobSection = (await created(call(bob, 'POST', '/sections', { name: 'Lavatrice' }))).id;
    ids.bobStore = (await created(call(bob, 'POST', '/stores', { name: 'Lidl' }))).id;
  });

  afterAll(async () => {
    // Le righe dispensa_* cadono in cascata con l'utente.
    await testDb()
      .delete(users)
      .where(inArray(users.id, [alice, bob]));
  });

  describe('il prodotto è una riga del foglio', () => {
    it('un prodotto ha marca, confezione, prezzo, negozio, scelta, extra e sezione', async () => {
      const product = await created(
        call(bob, 'POST', '/products', {
          name: 'Detergente piatti',
          brand: 'Svelto',
          packageQty: 3,
          unit: 'Litro',
          packagePrice: 2.97,
          storeId: ids.bobStore,
          choice: 'quality',
          note: 'Pacco da 3',
          sectionId: ids.bobSection,
        }),
      );
      expect(product).toMatchObject({
        name: 'Detergente piatti',
        brand: 'Svelto',
        packageQty: 3,
        unit: 'Litro',
        packagePrice: 2.97,
        storeId: ids.bobStore,
        choice: 'quality',
        note: 'Pacco da 3',
        sectionId: ids.bobSection,
        tracking: 'pieces',
        currentStock: 0,
        imageUrl: null,
      });
      expect(product.unitPrice).toBeCloseTo(0.99, 6);
      expect(product).not.toHaveProperty('options');
      expect(product).not.toHaveProperty('tagIds');
      expect(product).not.toHaveProperty('description');
    });

    it('basta il nome', async () => {
      const product = await created(call(bob, 'POST', '/products', { name: 'Scottex' }));
      for (const field of [
        'brand',
        'unit',
        'packageQty',
        'packagePrice',
        'unitPrice',
        'storeId',
        'choice',
        'note',
        'sectionId',
      ])
        expect(product[field], field).toBeNull();
    });

    it('in modifica null svuota un campo, omesso lo lascia', async () => {
      const product = await created(
        call(bob, 'POST', '/products', {
          name: 'Sale',
          brand: 'Finish',
          packageQty: 1,
          unit: 'Kilo',
          packagePrice: 1.05,
        }),
      );
      const res = await call(bob, 'PATCH', `/products/${product.id}`, {
        brand: null,
        packagePrice: null,
      });
      expect(res.status).toBe(200);
      const patched = (await res.json()) as Product;
      expect(patched).toMatchObject({
        brand: null,
        packagePrice: null,
        unitPrice: null,
        unit: 'Kilo',
        packageQty: 1,
      });
    });

    it('prezzo zero va bene, quantità zero no', async () => {
      const gift = await created(
        call(bob, 'POST', '/products', { name: 'Omaggio', packagePrice: 0 }),
      );
      expect(gift.packagePrice).toBe(0);
      const res = await call(bob, 'POST', '/products', { name: 'Vuoto', packageQty: 0 });
      expect(res.status).toBe(400);
    });

    it("l'elenco è in ordine di nome, poi marca", async () => {
      await created(call(alice, 'POST', '/products', { name: 'Latte', brand: 'Parmalat' }));
      await created(call(alice, 'POST', '/products', { name: 'Acqua', brand: 'Levissima' }));
      await created(call(alice, 'POST', '/products', { name: 'Latte', brand: 'Granarolo' }));
      const names = (await list(alice)).map((p) => `${p.name} ${p.brand}`);
      expect(names).toEqual(['Acqua Levissima', 'Latte Granarolo', 'Latte Parmalat']);
    });

    it('le opzioni non ci sono più', async () => {
      const product = await created(call(bob, 'POST', '/products', { name: 'Pasta' }));
      const res = await call(bob, 'POST', `/products/${product.id}/options`, { packageQty: 1 });
      expect(res.status).toBe(404);
    });
  });

  describe('sezioni', () => {
    it('sezioni: crea, rinomina, elimina; i prodotti restano senza sezione', async () => {
      const section = await created<{ id: string; name: string }>(
        call(bob, 'POST', '/sections', { name: 'Pulizia casa' }),
      );
      expect(section.name).toBe('Pulizia casa');
      const renamed = await call(bob, 'PATCH', `/sections/${section.id}`, { name: 'Pavimenti' });
      expect(renamed.status).toBe(200);
      expect(((await renamed.json()) as { name: string }).name).toBe('Pavimenti');

      const product = await created(
        call(bob, 'POST', '/products', { name: 'Candeggina', sectionId: section.id }),
      );
      const sections = (await (await call(bob, 'GET', '/sections')).json()) as { name: string }[];
      expect(sections.map((s) => s.name)).toContain('Pavimenti');

      expect((await call(bob, 'DELETE', `/sections/${section.id}`)).status).toBe(204);
      const after = (await list(bob)).find((p) => p.id === product.id);
      expect(after?.sectionId).toBeNull();
    });

    it('le sezioni di un altro utente non si vedono e non si cambiano', async () => {
      const sections = (await (await call(bob, 'GET', '/sections')).json()) as { id: string }[];
      expect(sections.map((s) => s.id)).not.toContain(ids.aliceSection);
      const res = await call(bob, 'PATCH', `/sections/${ids.aliceSection}`, { name: 'Mia' });
      expect(res.status).toBe(404);
    });
  });

  describe('negozio o sezione di un altro utente: 404', () => {
    it.each([
      ['il negozio', () => ({ storeId: ids.aliceStore })],
      ['la sezione', () => ({ sectionId: ids.aliceSection })],
    ])('non crea un prodotto con %s di un altro utente', async (_label, ref) => {
      const res = await call(bob, 'POST', '/products', { name: 'Altrui', ...ref() });
      expect(res.status).toBe(404);
      expect((await list(bob)).map((p) => p.name)).not.toContain('Altrui');
    });

    it.each([
      ['il negozio', () => ({ storeId: ids.aliceStore })],
      ['la sezione', () => ({ sectionId: ids.aliceSection })],
    ])('non aggiorna un prodotto con %s di un altro utente, nemmeno in parte', async (_l, ref) => {
      const product = await created(call(bob, 'POST', '/products', { name: 'Riso' }));
      const res = await call(bob, 'PATCH', `/products/${product.id}`, {
        name: 'Rinominato',
        ...ref(),
      });
      expect(res.status).toBe(404);
      const after = (await list(bob)).find((p) => p.id === product.id);
      expect(after?.name).toBe('Riso');
    });

    it('non registra un movimento con il negozio di un altro utente', async () => {
      const product = await created(call(bob, 'POST', '/products', { name: 'Olio' }));
      const res = await call(bob, 'POST', `/products/${product.id}/movements`, {
        type: 'add',
        quantity: 1,
        storeId: ids.aliceStore,
      });
      expect(res.status).toBe(404);
      const movements = (await (
        await call(bob, 'GET', `/products/${product.id}/movements`)
      ).json()) as unknown[];
      expect(movements).toEqual([]);
    });

    it('accetta sezione e negozio propri, e il movimento col negozio', async () => {
      const product = await created(
        call(bob, 'POST', '/products', {
          name: 'Caffè',
          sectionId: ids.bobSection,
          storeId: ids.bobStore,
        }),
      );
      const movement = await created<Record<string, unknown>>(
        call(bob, 'POST', `/products/${product.id}/movements`, {
          type: 'add',
          quantity: 2,
          storeId: ids.bobStore,
        }),
      );
      expect(movement).not.toHaveProperty('optionId');
      const patched = await call(bob, 'PATCH', `/products/${product.id}`, {
        storeId: ids.bobStore,
        sectionId: null,
      });
      expect(patched.status).toBe(200);
      expect(((await patched.json()) as Product).sectionId).toBeNull();
    });
  });
});
