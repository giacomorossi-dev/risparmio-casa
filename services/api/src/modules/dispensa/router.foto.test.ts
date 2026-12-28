// La foto dei prodotti della Dispensa sul DB di test (TEST_DATABASE_URL, vedi
// vitest.config.ts); senza si saltano.
import { randomUUID } from 'node:crypto';
import { OpenAPIHono } from '@hono/zod-openapi';
import { dispensaProductImages, users } from '@rc/db';
import { eq, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, expect, it } from 'vitest';

import type { UserContext } from '../../lib/user.ts';
import { describeWithTestDb, testDb } from '../../test/db.ts';
import { dispensaRouter } from './router.ts';

describeWithTestDb('dispensa: foto del prodotto', () => {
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

  const putPhoto = (
    user: string,
    id: string,
    bytes: Uint8Array,
    type = 'image/webp',
    headers: Record<string, string> = {},
  ) =>
    app.request(`/products/${id}/image`, {
      method: 'PUT',
      headers: { 'x-test-user': user, 'content-type': type, ...headers },
      body: bytes,
    });

  const newProduct = async (user: string, name: string) => {
    const group = await call(user, 'POST', '/groups', { name });
    expect(group.status).toBe(201);
    const { id: groupId } = (await group.json()) as { id: string };
    const res = await call(user, 'POST', '/products', { groupId, unit: 'Unità' });
    expect(res.status).toBe(201);
    return ((await res.json()) as { id: string }).id;
  };

  const imageUrlOf = async (user: string, id: string) => {
    const list = (await (await call(user, 'GET', '/products')).json()) as {
      id: string;
      imageUrl: string | null;
    }[];
    return list.find((p) => p.id === id)?.imageUrl;
  };

  const bytesOf = async (res: Response) => [...new Uint8Array(await res.arrayBuffer())];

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
  });

  afterAll(async () => {
    // Le righe dispensa_* cadono in cascata con l'utente.
    await testDb()
      .delete(users)
      .where(inArray(users.id, [alice, bob]));
  });

  it('PUT e poi GET restituisce gli stessi byte col loro tipo e una cache lunga', async () => {
    const id = await newProduct(alice, 'Caffè');
    expect((await putPhoto(alice, id, new Uint8Array([1, 2, 3, 4]))).status).toBe(204);
    const res = await call(alice, 'GET', `/products/${id}/image`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('image/webp');
    expect(res.headers.get('cache-control')).toContain('immutable');
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(await bytesOf(res)).toEqual([1, 2, 3, 4]);
  });

  it('il prodotto porta l’indirizzo della foto, che cambia a ogni foto nuova', async () => {
    const id = await newProduct(alice, 'Latte');
    expect(await imageUrlOf(alice, id)).toBeNull();
    await putPhoto(alice, id, new Uint8Array([1, 2]), 'image/jpeg');
    const first = await imageUrlOf(alice, id);
    expect(first).toMatch(new RegExp(`^/api/dispensa/products/${id}/image\\?v=\\d+$`));
    await new Promise((resolve) => setTimeout(resolve, 5));
    await putPhoto(alice, id, new Uint8Array([9, 9]), 'image/png');
    const second = await imageUrlOf(alice, id);
    expect(second).not.toBe(first);
    const res = await call(alice, 'GET', `/products/${id}/image`);
    expect(res.headers.get('content-type')).toBe('image/png');
    expect(await bytesOf(res)).toEqual([9, 9]);
  });

  it('DELETE toglie la foto', async () => {
    const id = await newProduct(alice, 'Sale');
    await putPhoto(alice, id, new Uint8Array([7]));
    expect((await call(alice, 'DELETE', `/products/${id}/image`)).status).toBe(204);
    expect((await call(alice, 'GET', `/products/${id}/image`)).status).toBe(404);
    expect(await imageUrlOf(alice, id)).toBeNull();
    expect((await call(alice, 'DELETE', `/products/${id}/image`)).status).toBe(204);
  });

  it('rifiuta un tipo sbagliato, una foto vuota o troppo grande', async () => {
    const id = await newProduct(alice, 'Riso');
    expect((await putPhoto(alice, id, new Uint8Array([1]), 'text/plain')).status).toBe(415);
    expect((await putPhoto(alice, id, new Uint8Array([]), 'image/png')).status).toBe(400);
    const big = new Uint8Array(1_048_577);
    expect((await putPhoto(alice, id, big, 'image/jpeg')).status).toBe(413);
    expect(await imageUrlOf(alice, id)).toBeNull();
  });

  it('accetta il tipo con i parametri dopo il punto e virgola', async () => {
    const id = await newProduct(alice, 'Olio');
    const res = await putPhoto(alice, id, new Uint8Array([5]), 'image/jpeg; charset=binary');
    expect(res.status).toBe(204);
    const got = await call(alice, 'GET', `/products/${id}/image`);
    expect(got.headers.get('content-type')).toBe('image/jpeg');
  });

  it('la foto del prodotto di un altro non si vede né si cambia', async () => {
    const id = await newProduct(alice, 'Pasta');
    await putPhoto(alice, id, new Uint8Array([3, 3]));
    expect((await putPhoto(bob, id, new Uint8Array([4]))).status).toBe(404);
    expect((await call(bob, 'DELETE', `/products/${id}/image`)).status).toBe(404);
    expect((await call(bob, 'GET', `/products/${id}/image`)).status).toBe(404);
    const res = await call(alice, 'GET', `/products/${id}/image`);
    expect(await bytesOf(res)).toEqual([3, 3]);
  });

  it('cancellando il prodotto si cancella la foto', async () => {
    const id = await newProduct(alice, 'Zucchero');
    await putPhoto(alice, id, new Uint8Array([1]));
    expect((await call(alice, 'DELETE', `/products/${id}`)).status).toBe(204);
    const rows = await testDb()
      .select({ productId: dispensaProductImages.productId })
      .from(dispensaProductImages)
      .where(eq(dispensaProductImages.productId, id));
    expect(rows).toEqual([]);
  });

  it('una scrittura da un altro sito è rifiutata', async () => {
    const id = await newProduct(alice, 'Farina');
    const res = await putPhoto(alice, id, new Uint8Array([1]), 'image/webp', {
      'sec-fetch-site': 'cross-site',
    });
    expect(res.status).toBe(403);
    const del = await app.request(`/products/${id}/image`, {
      method: 'DELETE',
      headers: { 'x-test-user': alice, 'sec-fetch-site': 'cross-site' },
    });
    expect(del.status).toBe(403);
    expect(await imageUrlOf(alice, id)).toBeNull();
  });
});
