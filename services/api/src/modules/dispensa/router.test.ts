// Test d'integrazione dell'API Dispensa su un Postgres vero (con migrazioni).
// Saltati senza DATABASE_URL, così la CI senza DB resta verde. In locale:
//   docker compose up -d postgres
//   DATABASE_URL=postgres://rc:rc@localhost:5433/risparmiocasa bunx vitest run
import { randomUUID } from 'node:crypto';
import { OpenAPIHono } from '@hono/zod-openapi';
import { createDb, users } from '@rc/db';
import { inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { UserContext } from '../../lib/user.ts';
import { dispensaRouter } from './router.ts';

const databaseUrl = process.env.DATABASE_URL;

describe.skipIf(!databaseUrl)('dispensa: tag, negozi e opzioni di un altro utente', () => {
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

  const created = async (res: Response | Promise<Response>) => {
    const r = await res;
    expect(r.status).toBe(201);
    return (await r.json()) as { id: string };
  };

  const ids = {} as Record<
    'aliceTag' | 'aliceStore' | 'aliceOption' | 'bobTag' | 'bobStore' | 'bobProduct',
    string
  > & { bobOption: string; bobOtherOption: string };

  beforeAll(async () => {
    const rows = await createDb(databaseUrl ?? '')
      .insert(users)
      .values([
        { email: `alice-${randomUUID()}@test.local` },
        { email: `bob-${randomUUID()}@test.local` },
      ])
      .returning();
    alice = rows[0]?.id ?? '';
    bob = rows[1]?.id ?? '';

    ids.aliceTag = (
      await created(call(alice, 'POST', '/tags', { label: 'Bio', color: '#0a0' }))
    ).id;
    ids.aliceStore = (await created(call(alice, 'POST', '/stores', { name: 'Coop' }))).id;
    const aliceProduct = await created(
      call(alice, 'POST', '/products', { name: 'Riso', unit: 'kg' }),
    );
    ids.aliceOption = (
      await created(call(alice, 'POST', `/products/${aliceProduct.id}/options`, { packageQty: 1 }))
    ).id;

    ids.bobTag = (
      await created(call(bob, 'POST', '/tags', { label: 'Offerta', color: '#a00' }))
    ).id;
    ids.bobStore = (await created(call(bob, 'POST', '/stores', { name: 'Lidl' }))).id;
    ids.bobProduct = (
      await created(call(bob, 'POST', '/products', { name: 'Pasta', unit: 'kg' }))
    ).id;
    ids.bobOption = (
      await created(call(bob, 'POST', `/products/${ids.bobProduct}/options`, { packageQty: 0.5 }))
    ).id;
    const bobOther = await created(call(bob, 'POST', '/products', { name: 'Olio', unit: 'l' }));
    ids.bobOtherOption = (
      await created(call(bob, 'POST', `/products/${bobOther.id}/options`, { packageQty: 1 }))
    ).id;
  });

  afterAll(async () => {
    // Le righe dispensa_* cadono in cascata con l'utente.
    await createDb(databaseUrl ?? '')
      .delete(users)
      .where(inArray(users.id, [alice, bob]));
  });

  it('non crea un prodotto con il tag di un altro utente', async () => {
    const res = await call(bob, 'POST', '/products', {
      name: 'Prodotto con tag altrui',
      unit: 'pz',
      tagIds: [ids.aliceTag],
    });
    expect(res.status).toBe(404);

    const list = (await (await call(bob, 'GET', '/products')).json()) as { name: string }[];
    expect(list.map((p) => p.name)).not.toContain('Prodotto con tag altrui');
  });

  it('non aggiorna un prodotto con il tag di un altro utente, nemmeno in parte', async () => {
    const res = await call(bob, 'PATCH', `/products/${ids.bobProduct}`, {
      name: 'Rinominato',
      tagIds: [ids.aliceTag],
    });
    expect(res.status).toBe(404);

    const list = (await (await call(bob, 'GET', '/products')).json()) as {
      id: string;
      name: string;
      tagIds: string[];
    }[];
    const product = list.find((p) => p.id === ids.bobProduct);
    expect(product?.name).toBe('Pasta');
    expect(product?.tagIds).toEqual([]);
  });

  it("non crea un'opzione con il negozio di un altro utente", async () => {
    const res = await call(bob, 'POST', `/products/${ids.bobProduct}/options`, {
      packageQty: 1,
      storeId: ids.aliceStore,
    });
    expect(res.status).toBe(404);
  });

  it("non sposta un'opzione sul negozio di un altro utente", async () => {
    const res = await call(bob, 'PATCH', `/products/${ids.bobProduct}/options/${ids.bobOption}`, {
      storeId: ids.aliceStore,
    });
    expect(res.status).toBe(404);
  });

  it.each([
    ['il negozio di un altro utente', () => ({ storeId: ids.aliceStore })],
    ["l'opzione di un altro utente", () => ({ optionId: ids.aliceOption })],
    ["l'opzione di un altro prodotto", () => ({ optionId: ids.bobOtherOption })],
  ])('non registra un movimento con %s', async (_label, ref) => {
    const res = await call(bob, 'POST', `/products/${ids.bobProduct}/movements`, {
      type: 'add',
      quantity: 1,
      ...ref(),
    });
    expect(res.status).toBe(404);

    const movements = (await (
      await call(bob, 'GET', `/products/${ids.bobProduct}/movements`)
    ).json()) as unknown[];
    expect(movements).toEqual([]);
  });

  it('accetta tag, negozi e opzioni propri', async () => {
    const product = await created(
      call(bob, 'POST', '/products', { name: 'Caffè', unit: 'kg', tagIds: [ids.bobTag] }),
    );
    const option = await created(
      call(bob, 'POST', `/products/${product.id}/options`, {
        packageQty: 0.25,
        storeId: ids.bobStore,
      }),
    );
    await created(
      call(bob, 'POST', `/products/${product.id}/movements`, {
        type: 'add',
        quantity: 2,
        storeId: ids.bobStore,
        optionId: option.id,
      }),
    );
    const patched = await call(bob, 'PATCH', `/products/${product.id}/options/${option.id}`, {
      storeId: ids.bobStore,
    });
    expect(patched.status).toBe(200);
  });
});
