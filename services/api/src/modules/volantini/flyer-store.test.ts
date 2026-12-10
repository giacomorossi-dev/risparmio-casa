import { type Database, schema } from '@rc/db';
import type { Flyer, Product } from '@rc/dc/model';
import type { FlyerPage } from '@rc/dc/server';
import { eq } from 'drizzle-orm';
import { beforeAll, beforeEach, expect, it } from 'vitest';

import { describeWithTestDb, resetCommonTables, testDb } from '../../test/db.ts';
import { createFlyerStore, FLYER_KEEP_DAYS } from './flyer-store.ts';

const DAY = 24 * 60 * 60 * 1000;

const flyer = (url = 'https://dc.test/volantino/a'): Flyer => ({
  name: 'Conad',
  imageUrl: 'https://img.test/a.jpg',
  category: { name: 'Iper e super', url: 'https://www.doveconviene.it/iper-e-super' },
  slug: 'conad',
  url,
  title: 'BIS',
});

const products = (n: number): Product[] =>
  Array.from({ length: n }, (_, i) => ({
    name: `Prodotto ${i}`,
    price: i === 1 ? null : i + 0.5,
    imageUrl: i === 2 ? null : `https://img.test/${i}.jpg`,
  }));

const page = (n: number): FlyerPage => ({ products: products(n), validUntil: '2026-12-31' });

/** fetchPage finto: conta le chiamate; `gate` lo tiene in sospeso finché non lo si apre. */
function fakeFetch(result: FlyerPage, gate?: Promise<void>) {
  const calls: string[] = [];
  const fetchPage = async (url: string): Promise<FlyerPage> => {
    calls.push(url);
    await gate;
    return result;
  };
  return { calls, fetchPage };
}

describeWithTestDb('flyer store', () => {
  // Preso in beforeAll, non qui: il corpo del describe gira anche quando i test
  // si saltano, e senza TEST_DATABASE_URL testDb() lancia.
  let db: Database;
  beforeAll(() => {
    db = testDb();
  });
  beforeEach(() => resetCommonTables(db));

  it('lo stesso volantino cercato di nuovo non si riscarica', async () => {
    const { calls, fetchPage } = fakeFetch(page(3));
    const store = createFlyerStore(db, fetchPage);
    const first = await store.flyerPage(flyer());
    const second = await store.flyerPage(flyer());
    expect(calls).toHaveLength(1);
    expect(second).toEqual(first);
    expect(second.validUntil).toBe('2026-12-31');
  });

  it('due ricerche contemporanee dello stesso volantino nuovo: un download, una riga', async () => {
    let open!: () => void;
    const gate = new Promise<void>((r) => {
      open = r;
    });
    const { calls, fetchPage } = fakeFetch(page(3), gate);
    const store = createFlyerStore(db, fetchPage);
    const a = store.flyerPage(flyer());
    const b = store.flyerPage(flyer());
    // Entrambe in attesa dello stesso download in corso.
    await new Promise((r) => setTimeout(r, 20));
    expect(calls).toHaveLength(1);
    open();
    const [pa, pb] = await Promise.all([a, b]);
    expect(pb).toEqual(pa);
    expect(calls).toHaveLength(1);
    expect(await db.select().from(schema.volantiniFlyers)).toHaveLength(1);
    expect(await db.select().from(schema.volantiniFlyerProducts)).toHaveLength(3);
  });

  it("una ricerca annullata non fa fallire l'altra sullo stesso volantino", async () => {
    let open!: () => void;
    const gate = new Promise<void>((r) => {
      open = r;
    });
    const { calls, fetchPage } = fakeFetch(page(2), gate);
    const store = createFlyerStore(db, fetchPage);
    const controller = new AbortController();
    const a = store.flyerPage(flyer(), controller.signal);
    const b = store.flyerPage(flyer());
    await new Promise((r) => setTimeout(r, 20));
    expect(calls).toHaveLength(1);
    controller.abort(new Error('annullata'));
    await expect(a).rejects.toThrow('annullata');
    open();
    expect((await b).products).toHaveLength(2);
    expect(calls).toHaveLength(1);
  });

  it('un download fallito arriva a tutti e la volta dopo si riprova', async () => {
    let fail = true;
    let calls = 0;
    const fetchPage = async (): Promise<FlyerPage> => {
      calls++;
      await new Promise((r) => setTimeout(r, 20));
      if (fail) throw new Error('dc giù');
      return page(1);
    };
    const store = createFlyerStore(db, fetchPage);
    const results = await Promise.allSettled([store.flyerPage(flyer()), store.flyerPage(flyer())]);
    expect(results.map((r) => r.status)).toEqual(['rejected', 'rejected']);
    expect(calls).toBe(1);
    fail = false;
    expect((await store.flyerPage(flyer())).products).toHaveLength(1);
    expect(calls).toBe(2);
  });

  it('si salvano tutti i prodotti, nell’ordine della pagina', async () => {
    const { fetchPage } = fakeFetch(page(3));
    const store = createFlyerStore(db, fetchPage);
    await store.flyerPage(flyer());
    const rows = await db
      .select()
      .from(schema.volantiniFlyerProducts)
      .orderBy(schema.volantiniFlyerProducts.position);
    expect(rows.map((r) => [r.position, r.name])).toEqual([
      [0, 'Prodotto 0'],
      [1, 'Prodotto 1'],
      [2, 'Prodotto 2'],
    ]);
    const [saved] = await db.select().from(schema.volantiniFlyers);
    expect(saved).toMatchObject({
      url: 'https://dc.test/volantino/a',
      retailerSlug: 'conad',
      retailerName: 'Conad',
      title: 'BIS',
      categorySlug: 'iper-e-super',
      validUntil: '2026-12-31',
    });
  });

  it('un volantino letto senza prodotti non si salva', async () => {
    const { fetchPage } = fakeFetch({ products: [], validUntil: null });
    const store = createFlyerStore(db, fetchPage);
    expect(await store.flyerPage(flyer())).toEqual({ products: [], validUntil: null });
    expect(await db.select().from(schema.volantiniFlyers)).toHaveLength(0);
  });

  it("un volantino senza prodotti non si riscarica per un'ora", async () => {
    const { calls, fetchPage } = fakeFetch({ products: [], validUntil: null });
    let now = new Date('2026-12-01T10:00:00Z');
    const store = createFlyerStore(db, fetchPage, () => now);
    await store.flyerPage(flyer());
    now = new Date(now.getTime() + 59 * 60 * 1000);
    await store.flyerPage(flyer());
    expect(calls).toHaveLength(1);
    now = new Date(now.getTime() + 2 * 60 * 1000);
    await store.flyerPage(flyer());
    expect(calls).toHaveLength(2);
    expect(await db.select().from(schema.volantiniFlyers)).toHaveLength(0);
  });

  it('un volantino senza url non tocca dc', async () => {
    const { calls, fetchPage } = fakeFetch(page(3));
    const store = createFlyerStore(db, fetchPage);
    const { url: _url, ...noUrl } = flyer();
    expect(await store.flyerPage(noUrl)).toEqual({ products: [], validUntil: null });
    expect(calls).toHaveLength(0);
  });

  it('rileggerlo dal DB aggiorna "usato l’ultima volta"', async () => {
    const { fetchPage } = fakeFetch(page(2));
    let now = new Date('2026-12-01T10:00:00Z');
    const store = createFlyerStore(db, fetchPage, () => now);
    await store.flyerPage(flyer());
    const [before] = await db.select().from(schema.volantiniFlyers);
    expect(before?.lastUsedAt).toEqual(now);
    now = new Date(now.getTime() + 3 * DAY);
    await store.flyerPage(flyer());
    const [after] = await db.select().from(schema.volantiniFlyers);
    expect(after?.lastUsedAt).toEqual(now);
    expect(after?.readAt).toEqual(before?.readAt);
  });

  it('la pulizia cancella i volantini non usati da più di 7 giorni', async () => {
    expect(FLYER_KEEP_DAYS).toBe(7);
    const { fetchPage } = fakeFetch(page(2));
    const now = new Date('2026-12-10T10:00:00Z');
    const store = createFlyerStore(db, fetchPage, () => now);
    await store.flyerPage(flyer('https://dc.test/volantino/vecchio'));
    await store.flyerPage(flyer('https://dc.test/volantino/recente'));
    await db
      .update(schema.volantiniFlyers)
      .set({ lastUsedAt: new Date(now.getTime() - 8 * DAY) })
      .where(eq(schema.volantiniFlyers.url, 'https://dc.test/volantino/vecchio'));
    await db
      .update(schema.volantiniFlyers)
      .set({ lastUsedAt: new Date(now.getTime() - 6 * DAY) })
      .where(eq(schema.volantiniFlyers.url, 'https://dc.test/volantino/recente'));
    expect(await store.deleteUnused()).toBe(1);
    const left = await db.select().from(schema.volantiniFlyers);
    expect(left.map((f) => f.url)).toEqual(['https://dc.test/volantino/recente']);
    expect(await db.select().from(schema.volantiniFlyerProducts)).toHaveLength(2);
  });
});
