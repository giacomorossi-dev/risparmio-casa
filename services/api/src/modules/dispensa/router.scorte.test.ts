// Le voci a pezzi o a occhio: modo, livello e data del controllo stanno sulla voce, la
// scorta a pezzi sulle sue varianti (DB di test).
import { randomUUID } from 'node:crypto';
import { OpenAPIHono } from '@hono/zod-openapi';
import { users } from '@rc/db';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';

import type { UserContext } from '../../lib/user.ts';
import { describeWithTestDb, testDb } from '../../test/db.ts';
import { dispensaRouter } from './router.ts';

interface Group {
  id: string;
  name: string;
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
    return (await r.json()) as Group;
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

  /** Una voce col nome e i campi dati, e una sua variante. */
  const variant = async (name: string) => {
    const group = await json(call('POST', '/groups', { name }), 201);
    return json(call('POST', '/products', { groupId: group.id, unit: 'Pezzo' }), 201);
  };

  it('una voce nuova è a pezzi, senza livello', async () => {
    const g = await json(call('POST', '/groups', { name: 'Latte' }), 201);
    expect(g).toMatchObject({ tracking: 'pieces', level: null, levelCheckedAt: null });
  });

  it('a occhio: il livello segna la data del controllo, anche quando è lo stesso', async () => {
    const g = await json(call('POST', '/groups', { name: 'Detersivo' }), 201);
    const set = await json(call('PATCH', `/groups/${g.id}`, { tracking: 'level', level: 2 }));
    expect(set).toMatchObject({ tracking: 'level', level: 2 });
    expect(Date.now() - Date.parse(set.levelCheckedAt ?? '')).toBeLessThan(60_000);

    await new Promise((r) => setTimeout(r, 20));
    const again = await json(call('PATCH', `/groups/${g.id}`, { level: 2 }));
    expect(Date.parse(again.levelCheckedAt ?? '')).toBeGreaterThan(
      Date.parse(set.levelCheckedAt ?? ''),
    );

    // Tornando a pezzi il livello resta, per quando si torna a occhio.
    const back = await json(call('PATCH', `/groups/${g.id}`, { tracking: 'pieces' }));
    expect(back).toMatchObject({ tracking: 'pieces', level: 2 });
  });

  it('si può creare già a occhio, col livello', async () => {
    const g = await json(
      call('POST', '/groups', { name: 'Sale', tracking: 'level', level: 1 }),
      201,
    );
    expect(g).toMatchObject({ tracking: 'level', level: 1 });
    expect(g.levelCheckedAt).not.toBeNull();
  });

  it('il livello va da 0 (finito) a 3 (tanto)', async () => {
    const g = await json(call('POST', '/groups', { name: 'Caffè' }), 201);
    expect((await call('PATCH', `/groups/${g.id}`, { level: 4 })).status).toBe(400);
    expect((await call('PATCH', `/groups/${g.id}`, { level: -1 })).status).toBe(400);
    expect((await call('PATCH', `/groups/${g.id}`, { level: 1.5 })).status).toBe(400);
    expect((await call('PATCH', `/groups/${g.id}`, { tracking: 'litri' })).status).toBe(400);
    expect(await json(call('PATCH', `/groups/${g.id}`, { level: 0 }))).toMatchObject({
      level: 0,
    });
  });

  it('la variante prende il modo dalla voce, e il livello non lo porta', async () => {
    const g = await json(call('POST', '/groups', { name: 'Ammorbidente' }), 201);
    const p = await json(call('POST', '/products', { groupId: g.id }), 201);
    expect(p).toMatchObject({ tracking: 'pieces' });
    await json(call('PATCH', `/groups/${g.id}`, { tracking: 'level', level: 3 }));
    const [after] = ((await (await call('GET', '/products')).json()) as Group[]).filter(
      (x) => x.id === p.id,
    );
    expect(after).toMatchObject({ tracking: 'level' });
    expect(after).not.toHaveProperty('level');
    expect(after).not.toHaveProperty('levelCheckedAt');
  });

  it('uno scarico non porta la scorta sotto zero', async () => {
    const p = await variant('Uova');
    const move = (type: string, quantity: number) =>
      call('POST', `/products/${p.id}/movements`, { type, quantity });
    expect((await move('add', 1)).status).toBe(201);
    expect((await move('remove', 2)).status).toBe(409);
    expect((await move('remove', 1)).status).toBe(201);
    expect((await move('remove', 1)).status).toBe(409);
  });

  it('le voci e le varianti arrivano in ordine di nome, anche dopo una modifica', async () => {
    const z = await json(call('POST', '/groups', { name: 'Zucchero' }), 201);
    await json(call('POST', '/products', { groupId: z.id }), 201);
    await variant('Aceto');
    await json(call('PATCH', `/groups/${z.id}`, { tracking: 'level', level: 1 }));
    for (const path of ['/groups', '/products']) {
      const names = ((await (await call('GET', path)).json()) as { name: string }[]).map(
        (p) => p.name,
      );
      expect(names, path).toEqual([...names].sort((a, b) => a.localeCompare(b, 'it')));
    }
  });

  it('cambiare il nome non tocca la data del controllo', async () => {
    const g = await json(call('POST', '/groups', { name: 'Pasta' }), 201);
    const set = await json(call('PATCH', `/groups/${g.id}`, { tracking: 'level', level: 3 }));
    const renamed = await json(call('PATCH', `/groups/${g.id}`, { name: 'Pasta corta' }));
    expect(renamed.levelCheckedAt).toBe(set.levelCheckedAt);
  });
});
