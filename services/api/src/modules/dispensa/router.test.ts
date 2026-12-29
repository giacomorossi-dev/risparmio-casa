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

type Product = Record<string, unknown> & { id: string; name: string; groupId: string };

describeWithTestDb('dispensa: prodotti, marche, confezioni e categorie', () => {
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

  /** Una voce (nome e sezione) con una variante (il resto): la variante. */
  const newProduct = async (
    user: string,
    { name, sectionId, ...rest }: Record<string, unknown>,
  ) => {
    const group = await created(call(user, 'POST', '/groups', { name, sectionId }));
    return created(call(user, 'POST', '/products', { ...rest, groupId: group.id }));
  };

  const list = async (user: string) =>
    (await (await call(user, 'GET', '/products')).json()) as Product[];

  const ids = {} as Record<'aliceSection' | 'bobSection', string>;

  type Pack = { id: string; pieces: number; price: number | null; unitPrice: number | null };
  const packsOf = (p: Product) => p.packs as Pack[];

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
    ids.bobSection = (await created(call(bob, 'POST', '/sections', { name: 'Lavatrice' }))).id;
  });

  afterAll(async () => {
    // Le righe dispensa_* cadono in cascata con l'utente.
    await testDb()
      .delete(users)
      .where(inArray(users.id, [alice, bob]));
  });

  describe('la marca è un pezzo, con le sue confezioni', () => {
    it('una marca ha marca, nome, un pezzo, confezioni, scelta, extra e categoria', async () => {
      const product = await newProduct(bob, {
        name: 'Detergente piatti',
        brand: 'Svelto',
        variantName: 'Limone',
        packageQty: 1,
        unit: 'Litro',
        packs: [{ pieces: 3, price: 2.97 }],
        choice: 'quality',
        note: 'Profumato',
        sectionId: ids.bobSection,
      });
      expect(product).toMatchObject({
        name: 'Detergente piatti',
        brand: 'Svelto',
        variantName: 'Limone',
        packageQty: 1,
        unit: 'Litro',
        choice: 'quality',
        note: 'Profumato',
        sectionId: ids.bobSection,
        tracking: 'pieces',
        currentStock: 0,
        imageUrl: null,
      });
      const [pack] = packsOf(product);
      expect(pack).toMatchObject({ pieces: 3, price: 2.97 });
      // 2,97 € per 3 × 1 l.
      expect(pack?.unitPrice).toBeCloseTo(0.99, 6);
      for (const gone of ['packagePrice', 'unitPrice', 'storeId', 'piecesPerPack', 'options'])
        expect(product, gone).not.toHaveProperty(gone);
    });

    it('basta il prodotto: una singola senza prezzo', async () => {
      const product = await newProduct(bob, { name: 'Scottex' });
      expect(product.name).toBe('Scottex');
      for (const field of ['brand', 'variantName', 'unit', 'packageQty', 'choice', 'note'])
        expect(product[field], field).toBeNull();
      expect(packsOf(product)).toEqual([
        { id: expect.any(String), pieces: 1, price: null, unitPrice: null },
      ]);
    });

    it('le confezioni si danno dalla più piccola, a pari pezzi la meno cara', async () => {
      const product = await newProduct(bob, {
        name: 'Acqua',
        packageQty: 1.5,
        unit: 'Litro',
        packs: [
          { pieces: 6, price: 1.8 },
          { pieces: 1, price: 0.4 },
          { pieces: 6, price: 1.5 },
        ],
      });
      expect(packsOf(product).map((k) => [k.pieces, k.price])).toEqual([
        [1, 0.4],
        [6, 1.5],
        [6, 1.8],
      ]);
    });

    it('in modifica le confezioni con l’id restano, le nuove nascono, le altre spariscono', async () => {
      const product = await newProduct(bob, {
        name: 'Latte',
        packs: [
          { pieces: 1, price: 1 },
          { pieces: 6, price: 5 },
        ],
      });
      const [single, six] = packsOf(product);
      const res = await call(bob, 'PATCH', `/products/${product.id}`, {
        packs: [
          { id: single?.id, pieces: 1, price: 0.9 },
          { pieces: 12, price: 9 },
        ],
      });
      expect(res.status).toBe(200);
      const packs = packsOf((await res.json()) as Product);
      expect(packs.map((k) => [k.pieces, k.price])).toEqual([
        [1, 0.9],
        [12, 9],
      ]);
      expect(packs[0]?.id).toBe(single?.id);
      expect(packs.map((k) => k.id)).not.toContain(six?.id);
    });

    it('senza confezioni in modifica restano; vuote, troppe o pezzi sbagliati: 400', async () => {
      const product = await newProduct(bob, { name: 'Pane', packs: [{ pieces: 2, price: 1 }] });
      const res = await call(bob, 'PATCH', `/products/${product.id}`, { brand: 'Forno' });
      expect(packsOf((await res.json()) as Product)).toMatchObject([{ pieces: 2, price: 1 }]);
      for (const packs of [[], [{ pieces: 0 }], [{ pieces: 1000 }], [{ pieces: 2.5 }]])
        expect(
          (await call(bob, 'PATCH', `/products/${product.id}`, { packs })).status,
          JSON.stringify(packs),
        ).toBe(400);
    });

    it('in modifica null svuota un campo, omesso lo lascia', async () => {
      const product = await newProduct(bob, {
        name: 'Sale',
        brand: 'Finish',
        variantName: 'Grosso',
        packageQty: 1,
        unit: 'Kilo',
      });
      const res = await call(bob, 'PATCH', `/products/${product.id}`, {
        brand: null,
        variantName: null,
      });
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({
        brand: null,
        variantName: null,
        unit: 'Kilo',
        packageQty: 1,
      });
    });

    it('il nome della marca al più 80 caratteri', async () => {
      const own = await newProduct(bob, { name: 'Nome lungo' });
      const res = await call(bob, 'POST', '/products', {
        groupId: own.groupId,
        variantName: 'x'.repeat(81),
      });
      expect(res.status).toBe(400);
    });

    it('prezzo zero va bene, quantità zero no', async () => {
      const gift = await newProduct(bob, { name: 'Omaggio', packs: [{ pieces: 1, price: 0 }] });
      expect(packsOf(gift)[0]?.price).toBe(0);
      const res = await call(bob, 'POST', '/products', {
        groupId: gift.groupId,
        packageQty: 0,
      });
      expect(res.status).toBe(400);
    });

    it("l'elenco è in ordine di nome, poi marca", async () => {
      const milk = await newProduct(alice, { name: 'Latte', brand: 'Parmalat' });
      await newProduct(alice, { name: 'Acqua', brand: 'Levissima' });
      await created(
        call(alice, 'POST', '/products', { groupId: milk.groupId, brand: 'Granarolo' }),
      );
      const names = (await list(alice)).map((p) => `${p.name} ${p.brand}`);
      expect(names).toEqual(['Acqua Levissima', 'Latte Granarolo', 'Latte Parmalat']);
    });

    it('le opzioni e i negozi non ci sono più', async () => {
      const product = await newProduct(bob, { name: 'Pasta' });
      const res = await call(bob, 'POST', `/products/${product.id}/options`, { packageQty: 1 });
      expect(res.status).toBe(404);
      expect((await call(bob, 'GET', '/stores')).status).toBe(404);
    });
  });

  describe('il negozio sta sul carico', () => {
    const movementsOf = async (id: string) =>
      (await (await call(bob, 'GET', `/products/${id}/movements`)).json()) as {
        type: string;
        store: unknown;
      }[];

    it('un carico salva l’insegna o il nome scritto', async () => {
      const product = await newProduct(bob, { name: 'Olio' });
      const conad = await created<Record<string, unknown>>(
        call(bob, 'POST', `/products/${product.id}/movements`, {
          type: 'add',
          quantity: 2,
          store: { name: 'Conad', retailerSlug: 'conad' },
        }),
      );
      expect(conad.store).toEqual({ name: 'Conad', retailerSlug: 'conad' });
      expect(conad).not.toHaveProperty('storeId');
      const amazon = await created<Record<string, unknown>>(
        call(bob, 'POST', `/products/${product.id}/movements`, {
          type: 'add',
          quantity: 1,
          store: { name: 'Amazon' },
        }),
      );
      expect(amazon.store).toEqual({ name: 'Amazon', retailerSlug: null });
      const plain = await created<Record<string, unknown>>(
        call(bob, 'POST', `/products/${product.id}/movements`, { type: 'add', quantity: 1 }),
      );
      expect(plain.store).toBeNull();
      expect((await movementsOf(product.id)).map((m) => m.store)).toEqual(
        expect.arrayContaining([
          { name: 'Conad', retailerSlug: 'conad' },
          { name: 'Amazon', retailerSlug: null },
          null,
        ]),
      );
    });

    it('una quantità oltre 999.999 pezzi: 400, non un errore del server', async () => {
      const product = await newProduct(bob, { name: 'Acqua di troppo' });
      const res = await call(bob, 'POST', `/products/${product.id}/movements`, {
        type: 'add',
        quantity: 3_000_000_000,
      });
      expect(res.status).toBe(400);
      const ok = await call(bob, 'POST', `/products/${product.id}/movements`, {
        type: 'add',
        quantity: 999_999,
      });
      expect(ok.status).toBe(201);
    });

    it('uno scarico non salva il negozio', async () => {
      const product = await newProduct(bob, { name: 'Aceto' });
      await created(
        call(bob, 'POST', `/products/${product.id}/movements`, { type: 'add', quantity: 2 }),
      );
      const removed = await created<Record<string, unknown>>(
        call(bob, 'POST', `/products/${product.id}/movements`, {
          type: 'remove',
          quantity: 1,
          store: { name: 'Conad', retailerSlug: 'conad' },
        }),
      );
      expect(removed.store).toBeNull();
    });

    it('un negozio senza nome: 400', async () => {
      const product = await newProduct(bob, { name: 'Zucchero' });
      const res = await call(bob, 'POST', `/products/${product.id}/movements`, {
        type: 'add',
        quantity: 1,
        store: { name: '  ' },
      });
      expect(res.status).toBe(400);
    });
  });

  describe('sezioni', () => {
    it('sezioni: crea, rinomina, elimina; le voci restano senza sezione', async () => {
      const section = await created<{ id: string; name: string }>(
        call(bob, 'POST', '/sections', { name: 'Pulizia casa' }),
      );
      expect(section.name).toBe('Pulizia casa');
      const renamed = await call(bob, 'PATCH', `/sections/${section.id}`, { name: 'Pavimenti' });
      expect(renamed.status).toBe(200);
      expect(((await renamed.json()) as { name: string }).name).toBe('Pavimenti');

      const product = await newProduct(bob, { name: 'Candeggina', sectionId: section.id });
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

  describe('categoria di un altro utente: 404', () => {
    it('non crea una voce con la sezione di un altro utente', async () => {
      const res = await call(bob, 'POST', '/groups', {
        name: 'Altrui',
        sectionId: ids.aliceSection,
      });
      expect(res.status).toBe(404);
      const groups = (await (await call(bob, 'GET', '/groups')).json()) as { name: string }[];
      expect(groups.map((g) => g.name)).not.toContain('Altrui');
    });

    it('non aggiorna una voce con la sezione di un altro utente, nemmeno in parte', async () => {
      const product = await newProduct(bob, { name: 'Farro' });
      const res = await call(bob, 'PATCH', `/groups/${product.groupId}`, {
        name: 'Rinominato',
        sectionId: ids.aliceSection,
      });
      expect(res.status).toBe(404);
      const after = (await list(bob)).find((p) => p.id === product.id);
      expect(after?.name).toBe('Farro');
    });

    it('non sposta una marca nel prodotto di un altro utente', async () => {
      const mine = await newProduct(bob, { name: 'Riso', brand: 'Gallo' });
      const theirs = await newProduct(alice, { name: 'Riso' });
      const res = await call(bob, 'PATCH', `/products/${mine.id}`, {
        brand: 'Scotti',
        groupId: theirs.groupId,
      });
      expect(res.status).toBe(404);
      expect((await list(bob)).find((p) => p.id === mine.id)?.brand).toBe('Gallo');
    });

    it('accetta la propria categoria, e la toglie', async () => {
      const product = await newProduct(bob, { name: 'Caffè', sectionId: ids.bobSection });
      const group = await call(bob, 'PATCH', `/groups/${product.groupId}`, { sectionId: null });
      expect(group.status).toBe(200);
      expect((await list(bob)).find((p) => p.id === product.id)?.sectionId).toBeNull();
    });
  });
});
