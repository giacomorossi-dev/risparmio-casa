// Le voci a pezzi o a occhio: modo, livello e data del controllo (DB di test).
import { randomUUID } from 'node:crypto';
import { OpenAPIHono } from '@hono/zod-openapi';
import { users } from '@rc/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';

import type { UserContext } from '../../lib/user.ts';
import { describeWithTestDb, testDb } from '../../test/db.ts';
import { dispensaRouter } from './router.ts';

interface Product {
  id: string;
  tracking: string;
  level: number | null;
  levelCheckedAt: string | null;
}

describeWithTestDb('dispensa: a pezzi o a occhio', () => {
  let user = '';
  const app = new OpenAPIHono<UserContext>();
  app.use('*', async (c, next) => {
    c.set('userId', user);
    await next();
  });
  app.route('/', dispensaRouter());

  const call = (method: string, path: string, body?: unknown) =>
    app.request(path, {
      method,
      headers: { 'content-type': 'application/json' },
      ...(body !== undefined && { body: JSON.stringify(body) }),
    });
  const json = async (res: Response | Promise<Response>, status = 200) => {
    const r = await res;
    expect(r.status).toBe(status);
    return (await r.json()) as Product;
  };

  beforeAll(async () => {
    const [row] = await testDb()
      .insert(users)
      .values({ email: `scorte-${randomUUID()}@test.local` })
      .returning();
    user = row?.id ?? '';
  });
  afterAll(async () => {
    await testDb().delete(users).where(eq(users.id, user));
  });

  it('una voce nuova è a pezzi, senza livello', async () => {
    const p = await json(call('POST', '/products', { name: 'Latte', unit: 'Unità' }), 201);
    expect(p).toMatchObject({ tracking: 'pieces', level: null, levelCheckedAt: null });
  });

  it('a occhio: il livello segna la data del controllo, anche quando è lo stesso', async () => {
    const p = await json(call('POST', '/products', { name: 'Detersivo', unit: 'Unità' }), 201);
    const set = await json(call('PATCH', `/products/${p.id}`, { tracking: 'level', level: 2 }));
    expect(set).toMatchObject({ tracking: 'level', level: 2 });
    expect(Date.now() - Date.parse(set.levelCheckedAt ?? '')).toBeLessThan(60_000);

    await new Promise((r) => setTimeout(r, 20));
    const again = await json(call('PATCH', `/products/${p.id}`, { level: 2 }));
    expect(Date.parse(again.levelCheckedAt ?? '')).toBeGreaterThan(
      Date.parse(set.levelCheckedAt ?? ''),
    );

    // Tornando a pezzi il livello resta, per quando si torna a occhio.
    const back = await json(call('PATCH', `/products/${p.id}`, { tracking: 'pieces' }));
    expect(back).toMatchObject({ tracking: 'pieces', level: 2 });
  });

  it('si può creare già a occhio, col livello', async () => {
    const p = await json(
      call('POST', '/products', { name: 'Sale', unit: 'Unità', tracking: 'level', level: 1 }),
      201,
    );
    expect(p).toMatchObject({ tracking: 'level', level: 1 });
    expect(p.levelCheckedAt).not.toBeNull();
  });

  it('il livello va da 0 (finito) a 3 (tanto)', async () => {
    const p = await json(call('POST', '/products', { name: 'Caffè', unit: 'Unità' }), 201);
    expect((await call('PATCH', `/products/${p.id}`, { level: 4 })).status).toBe(400);
    expect((await call('PATCH', `/products/${p.id}`, { level: -1 })).status).toBe(400);
    expect((await call('PATCH', `/products/${p.id}`, { level: 1.5 })).status).toBe(400);
    expect((await call('PATCH', `/products/${p.id}`, { tracking: 'litri' })).status).toBe(400);
    expect(await json(call('PATCH', `/products/${p.id}`, { level: 0 }))).toMatchObject({
      level: 0,
    });
  });

  it('uno scarico non porta la scorta sotto zero', async () => {
    const p = await json(call('POST', '/products', { name: 'Uova', unit: 'Pezzo' }), 201);
    const move = (type: string, quantity: number) =>
      call('POST', `/products/${p.id}/movements`, { type, quantity });
    expect((await move('add', 1)).status).toBe(201);
    expect((await move('remove', 2)).status).toBe(409);
    expect((await move('remove', 1)).status).toBe(201);
    expect((await move('remove', 1)).status).toBe(409);
  });

  it('le voci arrivano in ordine di nome, anche dopo una modifica', async () => {
    const z = await json(call('POST', '/products', { name: 'Zucchero', unit: 'Pezzo' }), 201);
    await json(call('POST', '/products', { name: 'Aceto', unit: 'Pezzo' }), 201);
    await json(call('PATCH', `/products/${z.id}`, { tracking: 'level', level: 1 }));
    const r = await call('GET', '/products');
    const names = ((await r.json()) as { name: string }[]).map((p) => p.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'it')));
  });

  it('cambiare il nome non tocca la data del controllo', async () => {
    const p = await json(call('POST', '/products', { name: 'Pasta', unit: 'Unità' }), 201);
    const set = await json(call('PATCH', `/products/${p.id}`, { tracking: 'level', level: 3 }));
    const renamed = await json(call('PATCH', `/products/${p.id}`, { name: 'Pasta corta' }));
    expect(renamed.levelCheckedAt).toBe(set.levelCheckedAt);
  });
});
