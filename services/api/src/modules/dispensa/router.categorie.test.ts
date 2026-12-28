// Le categorie della dispensa (Cucina, Lavatrice…): icona, colore e un ordine scelto
// dall'utente (DB di test).
import { randomUUID } from 'node:crypto';
import { OpenAPIHono } from '@hono/zod-openapi';
import { users } from '@rc/db';
import { inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import type { UserContext } from '../../lib/user.ts';
import { describeWithTestDb, testDb } from '../../test/db.ts';
import { dispensaRouter } from './router.ts';

interface Category {
  id: string;
  name: string;
  icon: string;
  color: string;
  position: number;
}

describeWithTestDb('dispensa: categorie con icona, colore e ordine', () => {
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
  const list = async (user: string) =>
    (await (await call(user, 'GET', '/sections')).json()) as Category[];
  const create = async (user: string, body: Record<string, unknown>) => {
    const res = await call(user, 'POST', '/sections', body);
    expect(res.status).toBe(201);
    return (await res.json()) as Category;
  };

  beforeAll(async () => {
    const rows = await testDb()
      .insert(users)
      .values([
        { email: `cat-a-${randomUUID()}@test.local` },
        { email: `cat-b-${randomUUID()}@test.local` },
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

  describe('creare', () => {
    it('una categoria nuova va in fondo, col pacco grigio di partenza', async () => {
      const first = await create(alice, { name: 'Zucchero' });
      const second = await create(alice, { name: 'Acqua' });
      expect(first).toMatchObject({ icon: 'package', color: 'grigio' });
      expect(second.position).toBeGreaterThan(first.position);
      // In ordine di posizione, non di nome.
      expect((await list(alice)).map((c) => c.name)).toEqual(['Zucchero', 'Acqua']);
    });

    it('accetta icona e colore', async () => {
      const made = await create(alice, {
        name: 'Lavatrice',
        icon: 'washing-machine',
        color: 'cielo',
      });
      expect(made).toMatchObject({ icon: 'washing-machine', color: 'cielo' });
    });

    it('un’icona o un colore sconosciuti: 400', async () => {
      expect((await call(alice, 'POST', '/sections', { name: 'X', icon: 'razzo' })).status).toBe(
        400,
      );
      expect((await call(alice, 'POST', '/sections', { name: 'X', color: 'fucsia' })).status).toBe(
        400,
      );
    });
  });

  describe('modificare', () => {
    it('solo il colore lascia nome e icona', async () => {
      const made = await create(bob, { name: 'Cucina', icon: 'utensils', color: 'albicocca' });
      const res = await call(bob, 'PATCH', `/sections/${made.id}`, { color: 'menta' });
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ name: 'Cucina', icon: 'utensils', color: 'menta' });
    });

    it('senza nessun campo: 400', async () => {
      const made = await create(bob, { name: 'Vuota' });
      expect((await call(bob, 'PATCH', `/sections/${made.id}`, {})).status).toBe(400);
    });
  });

  describe('riordinare', () => {
    it('mette le categorie nell’ordine dato', async () => {
      const ids = (await list(alice)).map((c) => c.id);
      const reversed = [...ids].reverse();
      const res = await call(alice, 'PUT', '/sections/order', { ids: reversed });
      expect(res.status).toBe(200);
      expect(((await res.json()) as Category[]).map((c) => c.id)).toEqual(reversed);
      expect((await list(alice)).map((c) => c.id)).toEqual(reversed);
    });

    it('un elenco diverso da quello dell’utente: 409, e niente cambia', async () => {
      const before = (await list(alice)).map((c) => c.id);
      const bobIds = (await list(bob)).map((c) => c.id);
      for (const ids of [
        before.slice(1),
        [...before, randomUUID()],
        [...before.slice(1), ...bobIds.slice(0, 1)],
        [...before, before[0]],
      ]) {
        const res = await call(alice, 'PUT', '/sections/order', { ids });
        expect(res.status).toBe(409);
      }
      expect((await list(alice)).map((c) => c.id)).toEqual(before);
    });
  });
});
