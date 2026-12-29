// Dalla spesa alla dispensa: il carico degli acquisti e i collegamenti (DB di test).
import { randomUUID } from 'node:crypto';
import { OpenAPIHono } from '@hono/zod-openapi';
import { dispensaGroups, users } from '@rc/db';
import { inArray } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';

import type { UserContext } from '../../lib/user.ts';
import { describeWithTestDb, testDb } from '../../test/db.ts';
import { dispensaRouter } from './router.ts';

interface Product {
  id: string;
  groupId: string;
  name: string;
  tracking: string;
  currentStock: number;
}

interface Group {
  id: string;
  name: string;
  level: number | null;
  levelCheckedAt: string | null;
}

describeWithTestDb('dispensa: dalla spesa alla dispensa', () => {
  let alice = '';
  let bob = '';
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
  /** Una voce (nome, modo, livello) con una variante: la variante. */
  const created = async (user: string, body: Record<string, unknown>) => {
    const g = await call(user, 'POST', '/groups', body);
    expect(g.status).toBe(201);
    const { id: groupId } = (await g.json()) as Group;
    const r = await call(user, 'POST', '/products', { unit: 'Pezzo', groupId });
    expect(r.status).toBe(201);
    return (await r.json()) as Product;
  };
  const groups = async (user: string) =>
    (await (await call(user, 'GET', '/groups')).json()) as Group[];
  const groupOf = async (user: string, p: Product) =>
    (await groups(user)).find((g) => g.id === p.groupId);
  const products = async (user: string) =>
    (await (await call(user, 'GET', '/products')).json()) as Product[];
  const find = async (user: string, id: string) => (await products(user)).find((p) => p.id === id);

  beforeAll(async () => {
    const rows = await testDb()
      .insert(users)
      .values([
        { email: `spesa-a-${randomUUID()}@test.local` },
        { email: `spesa-b-${randomUUID()}@test.local` },
      ])
      .returning();
    alice = rows[0]?.id ?? '';
    bob = rows[1]?.id ?? '';
  });
  afterAll(async () => {
    await testDb()
      .delete(users)
      .where(inArray(users.id, [alice, bob]));
  });

  it('a pezzi somma, a occhio va a Tanto, una voce nuova nasce a pezzi; i collegamenti restano', async () => {
    const milk = await created(alice, { name: 'Latte' });
    const soap = await created(alice, { name: 'Sapone', tracking: 'level', level: 0 });
    const soapBefore = await groupOf(alice, soap);
    const res = await call(alice, 'POST', '/stock-in', {
      id: randomUUID(),
      items: [
        { productKey: 'latte', target: { productId: milk.id }, quantity: 2 },
        { productKey: 'Latte Parmalat', target: { productId: milk.id }, quantity: 2 },
        { productKey: 'sapone', target: { productId: soap.id }, quantity: 1 },
        { productKey: 'Pasta', target: { newName: 'Pasta' }, quantity: 3 },
      ],
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ updated: 3 });

    expect((await find(alice, milk.id))?.currentStock).toBe(4);
    // A occhio il livello è della voce.
    const soapNow = await groupOf(alice, soap);
    expect(soapNow).toMatchObject({ level: 3 });
    expect(Date.parse(soapNow?.levelCheckedAt ?? '')).toBeGreaterThan(
      Date.parse(soapBefore?.levelCheckedAt ?? ''),
    );
    const pasta = (await products(alice)).find((p) => p.name === 'Pasta');
    expect(pasta).toMatchObject({ tracking: 'pieces', currentStock: 3 });

    // Le chiavi si normalizzano come i nomi dei prodotti dei preset.
    const links = (await (await call(alice, 'GET', '/links')).json()) as unknown[];
    expect(links).toEqual(
      expect.arrayContaining([
        { productKey: 'latte', productId: milk.id, packId: null },
        { productKey: 'latte parmalat', productId: milk.id, packId: null },
        { productKey: 'sapone', productId: soap.id, packId: null },
        { productKey: 'pasta', productId: pasta?.id, packId: null },
      ]),
    );
  });

  it('un collegamento si cambia scegliendo un’altra voce', async () => {
    const a = await created(alice, { name: 'Caffè macinato' });
    const b = await created(alice, { name: 'Caffè in grani' });
    const load = (productId: string) =>
      call(alice, 'POST', '/stock-in', {
        id: randomUUID(),
        items: [{ productKey: 'caffè', target: { productId }, quantity: 1 }],
      });
    expect((await load(a.id)).status).toBe(200);
    expect((await load(b.id)).status).toBe(200);
    const links = (await (await call(alice, 'GET', '/links')).json()) as {
      productKey: string;
      productId: string;
    }[];
    expect(links.filter((l) => l.productKey === 'caffe')).toEqual([
      { productKey: 'caffe', productId: b.id, packId: null },
    ]);
  });

  it('una confezione aggiunge tutti i suoi pezzi; il collegamento la ricorda', async () => {
    const water = await created(alice, { name: 'Acqua' });
    const patched = await call(alice, 'PATCH', `/products/${water.id}`, {
      packs: [{ pieces: 1 }, { pieces: 6, price: 1.5 }],
    });
    const six = ((await patched.json()) as { packs: { id: string; pieces: number }[] }).packs.find(
      (k) => k.pieces === 6,
    );
    const res = await call(alice, 'POST', '/stock-in', {
      id: randomUUID(),
      items: [
        { productKey: 'acqua', target: { productId: water.id, packId: six?.id }, quantity: 2 },
      ],
    });
    expect(res.status).toBe(200);
    expect((await find(alice, water.id))?.currentStock).toBe(12);
    const links = (await (await call(alice, 'GET', '/links')).json()) as {
      productKey: string;
      packId: string | null;
    }[];
    expect(links.find((l) => l.productKey === 'acqua')?.packId).toBe(six?.id);

    // Tolta la confezione, il collegamento torna a null.
    await call(alice, 'PATCH', `/products/${water.id}`, { packs: [{ pieces: 1 }] });
    const after = (await (await call(alice, 'GET', '/links')).json()) as typeof links;
    expect(after.find((l) => l.productKey === 'acqua')?.packId).toBeNull();
  });

  it('la confezione di un’altra marca: 404, e niente carico', async () => {
    const oil = await created(alice, { name: 'Olio' });
    const vinegar = await created(alice, { name: 'Aceto' });
    const [vinegarPack] = (
      (await find(alice, vinegar.id)) as unknown as { packs: { id: string }[] }
    ).packs;
    const res = await call(alice, 'POST', '/stock-in', {
      id: randomUUID(),
      items: [
        { productKey: 'olio', target: { productId: oil.id, packId: vinegarPack?.id }, quantity: 1 },
      ],
    });
    expect(res.status).toBe(404);
    expect((await find(alice, oil.id))?.currentStock).toBe(0);
  });

  it('l’insegna dello scontrino va su ogni carico', async () => {
    const tea = await created(alice, { name: 'Tè' });
    const res = await call(alice, 'POST', '/stock-in', {
      id: randomUUID(),
      store: { name: 'Conad', retailerSlug: 'conad' },
      items: [
        { productKey: 'te', target: { productId: tea.id }, quantity: 1 },
        { productKey: 'tisana', target: { newName: 'Tisana' }, quantity: 2 },
      ],
    });
    expect(res.status).toBe(200);
    const tisana = (await products(alice)).find((p) => p.name === 'Tisana');
    for (const id of [tea.id, tisana?.id ?? '']) {
      const movements = (await (await call(alice, 'GET', `/products/${id}/movements`)).json()) as {
        store: unknown;
      }[];
      expect(movements.map((m) => m.store)).toEqual([{ name: 'Conad', retailerSlug: 'conad' }]);
    }
  });

  it('riprovare lo stesso carico non lo raddoppia', async () => {
    const oil = await created(alice, { name: 'Olio' });
    const body = {
      id: randomUUID(),
      items: [{ productKey: 'olio', target: { productId: oil.id }, quantity: 2 }],
    };
    expect((await call(alice, 'POST', '/stock-in', body)).status).toBe(200);
    const again = await call(alice, 'POST', '/stock-in', body);
    expect(again.status).toBe(200);
    // Dice lo stesso della prima volta: la risposta persa non fa credere a niente fatto.
    expect(await again.json()).toEqual({ updated: 1 });
    expect((await find(alice, oil.id))?.currentStock).toBe(2);
  });

  it('lo stesso id per un altro utente è un carico a parte', async () => {
    const id = randomUUID();
    const mine = await created(alice, { name: 'Farina' });
    const theirs = await created(bob, { name: 'Farina di Bob' });
    const send = (user: string, productId: string) =>
      call(user, 'POST', '/stock-in', {
        id,
        items: [{ productKey: 'farina', target: { productId }, quantity: 1 }],
      });
    expect(await (await send(alice, mine.id)).json()).toEqual({ updated: 1 });
    expect(await (await send(bob, theirs.id)).json()).toEqual({ updated: 1 });
    expect((await find(bob, theirs.id))?.currentStock).toBe(1);
  });

  it('«Nuova voce» col nome di una voce che c’è già usa quella', async () => {
    const bread = await created(alice, { name: 'Pane' });
    const res = await call(alice, 'POST', '/stock-in', {
      id: randomUUID(),
      items: [{ productKey: 'pane', target: { newName: 'PANE ' }, quantity: 2 }],
    });
    expect(await res.json()).toEqual({ updated: 1 });
    const breads = (await products(alice)).filter((p) => p.name.trim().toLowerCase() === 'pane');
    expect(breads.map((p) => p.id)).toEqual([bread.id]);
    expect((await find(alice, bread.id))?.currentStock).toBe(2);
  });

  it('«Nuova voce» col nome di una voce senza varianti le aggiunge una variante', async () => {
    const empty = await call(alice, 'POST', '/groups', { name: 'Burro' });
    const { id: groupId } = (await empty.json()) as Group;
    const res = await call(alice, 'POST', '/stock-in', {
      id: randomUUID(),
      items: [{ productKey: 'burro', target: { newName: 'Burro' }, quantity: 1 }],
    });
    expect(await res.json()).toEqual({ updated: 1 });
    expect((await groups(alice)).filter((g) => g.name === 'Burro')).toHaveLength(1);
    const butter = (await products(alice)).filter((p) => p.groupId === groupId);
    expect(butter).toMatchObject([{ name: 'Burro', currentStock: 1 }]);
  });

  it('una voce nuova dalla spesa ha la sua variante, che riceve i pezzi', async () => {
    const res = await call(alice, 'POST', '/stock-in', {
      id: randomUUID(),
      items: [{ productKey: 'yogurt', target: { newName: 'Yogurt' }, quantity: 2 }],
    });
    expect(await res.json()).toEqual({ updated: 1 });
    const [group] = (await groups(alice)).filter((g) => g.name === 'Yogurt');
    const variants = (await products(alice)).filter((p) => p.groupId === group?.id);
    expect(variants).toMatchObject([{ name: 'Yogurt', tracking: 'pieces', currentStock: 2 }]);
  });

  it('il livello sta tra 0 e 3 anche nel DB', async () => {
    await expect(
      testDb().insert(dispensaGroups).values({ userId: alice, name: 'Troppo', level: 5 }),
    ).rejects.toThrow();
  });

  it('la voce di un altro utente: niente carico, niente di niente', async () => {
    const mine = await created(alice, { name: 'Riso' });
    const theirs = await created(bob, { name: 'Riso di Bob' });
    const res = await call(alice, 'POST', '/stock-in', {
      id: randomUUID(),
      items: [
        { productKey: 'riso', target: { productId: mine.id }, quantity: 1 },
        { productKey: 'riso bob', target: { productId: theirs.id }, quantity: 1 },
      ],
    });
    expect(res.status).toBe(404);
    expect((await find(alice, mine.id))?.currentStock).toBe(0);
    expect((await find(bob, theirs.id))?.currentStock).toBe(0);
  });

  it('quantità e nomi da rifiutare', async () => {
    const p = await created(alice, { name: 'Sale' });
    const send = (item: Record<string, unknown>) =>
      call(alice, 'POST', '/stock-in', { id: randomUUID(), items: [item] });
    expect(
      (await send({ productKey: 'sale', target: { productId: p.id }, quantity: 0 })).status,
    ).toBe(400);
    expect((await send({ productKey: 'sale', target: { newName: ' ' }, quantity: 1 })).status).toBe(
      400,
    );
    expect(
      (await send({ productKey: '!!', target: { productId: p.id }, quantity: 1 })).status,
    ).toBe(400);
    expect((await call(alice, 'POST', '/stock-in', { id: randomUUID(), items: [] })).status).toBe(
      400,
    );
  });
});
