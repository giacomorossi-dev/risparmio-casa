// Le voci della dispensa (Detergente piatti) e le loro varianti (Svelto 1 l, Dexal 1 l):
// nome, sezione, modo e soglie stanno sulla voce (DB di test).
import { randomUUID } from 'node:crypto';
import { OpenAPIHono } from '@hono/zod-openapi';
import { users } from '@rc/db';
import { inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { UserContext } from '../../lib/user.ts';
import { describeWithTestDb, testDb } from '../../test/db.ts';
import { dispensaRouter } from './router.ts';

type Row = Record<string, unknown> & { id: string; name: string };

describeWithTestDb('dispensa: voci e varianti', () => {
  let alice = '';
  let bob = '';
  let bobSection = '';
  let aliceGroup = '';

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
  const json = async (res: Response | Promise<Response>, status = 200) => {
    const r = await res;
    expect(r.status).toBe(status);
    return (await r.json()) as Row;
  };
  const groups = async (user: string) =>
    (await (await call(user, 'GET', '/groups')).json()) as Row[];
  const products = async (user: string) =>
    (await (await call(user, 'GET', '/products')).json()) as Row[];

  beforeAll(async () => {
    const rows = await testDb()
      .insert(users)
      .values([
        { email: `voci-a-${randomUUID()}@test.local` },
        { email: `voci-b-${randomUUID()}@test.local` },
      ])
      .returning();
    alice = rows[0]?.id ?? '';
    bob = rows[1]?.id ?? '';
    bobSection = (await json(call(bob, 'POST', '/sections', { name: 'Cucina' }), 201)).id;
    aliceGroup = (await json(call(alice, 'POST', '/groups', { name: 'Di Alice' }), 201)).id;
  });
  afterAll(async () => {
    await testDb()
      .delete(users)
      .where(inArray(users.id, [alice, bob]));
  });

  describe('la voce', () => {
    it('ha nome, sezione, modo e soglie nella sua unità', async () => {
      const group = await json(
        call(bob, 'POST', '/groups', {
          name: 'Detergente piatti',
          sectionId: bobSection,
          lowBelow: 4,
          fullFrom: 5,
          countUnit: 'l',
        }),
        201,
      );
      expect(group).toMatchObject({
        name: 'Detergente piatti',
        sectionId: bobSection,
        tracking: 'pieces',
        level: null,
        levelCheckedAt: null,
        lowBelow: 4,
        fullFrom: 5,
        countUnit: 'l',
      });
      expect((await groups(bob)).map((g) => g.id)).toContain(group.id);
    });

    it('basta il nome: le soglie mancano, si conta a pezzi', async () => {
      const group = await json(call(bob, 'POST', '/groups', { name: 'Spugna' }), 201);
      expect(group).toMatchObject({ sectionId: null, lowBelow: null, fullFrom: null });
      expect(group.countUnit).toBeNull();
    });

    it('in modifica null toglie soglie e unità; fuori misura no', async () => {
      const group = await json(
        call(bob, 'POST', '/groups', { name: 'Sale', lowBelow: 1.5, countUnit: 'kg' }),
        201,
      );
      const patched = await json(
        call(bob, 'PATCH', `/groups/${group.id}`, { lowBelow: null, countUnit: null }),
      );
      expect(patched).toMatchObject({ name: 'Sale', lowBelow: null, countUnit: null });
      for (const bad of [{ lowBelow: 0 }, { fullFrom: -1 }, { countUnit: 'secchi' }, { name: '' }])
        expect(
          (await call(bob, 'PATCH', `/groups/${group.id}`, bad)).status,
          JSON.stringify(bad),
        ).toBe(400);
    });

    it('le voci arrivano in ordine di nome', async () => {
      await json(call(bob, 'POST', '/groups', { name: 'Zucchero' }), 201);
      await json(call(bob, 'POST', '/groups', { name: 'Aceto' }), 201);
      const names = (await groups(bob)).map((g) => g.name);
      expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'it')));
    });
  });

  describe('le varianti', () => {
    it('prendono nome, sezione e modo dalla voce', async () => {
      const group = await json(
        call(bob, 'POST', '/groups', { name: 'Brillantante', sectionId: bobSection }),
        201,
      );
      const variant = await json(
        call(bob, 'POST', '/products', { groupId: group.id, brand: 'Finish', packageQty: 0.8 }),
        201,
      );
      expect(variant).toMatchObject({
        groupId: group.id,
        name: 'Brillantante',
        brand: 'Finish',
        sectionId: bobSection,
        tracking: 'pieces',
      });

      await json(call(bob, 'PATCH', `/groups/${group.id}`, { name: 'Lucidante', sectionId: null }));
      const after = (await products(bob)).find((p) => p.id === variant.id);
      expect(after).toMatchObject({ name: 'Lucidante', sectionId: null });
    });

    it('senza voce non si crea', async () => {
      expect((await call(bob, 'POST', '/products', { brand: 'Svelto' })).status).toBe(400);
    });

    it('si spostano in un’altra voce', async () => {
      const a = await json(call(bob, 'POST', '/groups', { name: 'Balsamo 200ml' }), 201);
      const b = await json(call(bob, 'POST', '/groups', { name: 'Balsamo' }), 201);
      const variant = await json(call(bob, 'POST', '/products', { groupId: a.id }), 201);
      const moved = await json(call(bob, 'PATCH', `/products/${variant.id}`, { groupId: b.id }));
      expect(moved).toMatchObject({ groupId: b.id, name: 'Balsamo' });
    });

    it('eliminare la voce elimina le sue varianti', async () => {
      const group = await json(call(bob, 'POST', '/groups', { name: 'Candeggina' }), 201);
      const variant = await json(call(bob, 'POST', '/products', { groupId: group.id }), 201);
      await json(
        call(bob, 'POST', `/products/${variant.id}/movements`, { type: 'add', quantity: 2 }),
        201,
      );
      expect((await call(bob, 'DELETE', `/groups/${group.id}`)).status).toBe(204);
      expect((await groups(bob)).map((g) => g.id)).not.toContain(group.id);
      expect((await products(bob)).map((p) => p.id)).not.toContain(variant.id);
    });
  });

  describe('le voci di un altro utente', () => {
    it('non si vedono, non si cambiano, non si eliminano', async () => {
      expect((await groups(bob)).map((g) => g.id)).not.toContain(aliceGroup);
      expect((await call(bob, 'PATCH', `/groups/${aliceGroup}`, { name: 'Mia' })).status).toBe(404);
      expect((await call(bob, 'DELETE', `/groups/${aliceGroup}`)).status).toBe(404);
      expect((await groups(alice)).find((g) => g.id === aliceGroup)?.name).toBe('Di Alice');
    });

    it('non ricevono varianti, né create né spostate', async () => {
      expect((await call(bob, 'POST', '/products', { groupId: aliceGroup })).status).toBe(404);
      const own = await json(call(bob, 'POST', '/groups', { name: 'Riso' }), 201);
      const variant = await json(call(bob, 'POST', '/products', { groupId: own.id }), 201);
      const res = await call(bob, 'PATCH', `/products/${variant.id}`, { groupId: aliceGroup });
      expect(res.status).toBe(404);
      expect((await products(bob)).find((p) => p.id === variant.id)?.groupId).toBe(own.id);
      expect(await products(alice)).toEqual([]);
    });
  });
});
