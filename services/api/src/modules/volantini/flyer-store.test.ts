import { schema } from '@rc/db';
import { CATEGORIES, type Flyer } from '@rc/dc/model';
import type { FoundFlyers } from '@rc/dc/server';
import { eq } from 'drizzle-orm';
import { beforeEach, expect, it } from 'vitest';

import { describeWithTestDb, resetCommonTables, testDb } from '../../test/db.ts';
import { createFlyerStore, type FlyerStore } from './flyer-store.ts';

const iper = CATEGORIES[0] as (typeof CATEGORIES)[number];
const discount = CATEGORIES[1] as (typeof CATEGORIES)[number];
const T = '2026-12-13T10:00:00Z';

const flyer = (slug: string, id: number, extra: Partial<Flyer> = {}): Flyer => ({
  name: slug === 'lidl' ? 'Lidl' : 'Coop',
  slug,
  imageUrl: `https://img.test/${id}.jpg`,
  category: iper,
  url: `https://www.doveconviene.it/iper-e-super/${slug}/volantino/x?flyerId=${id}&flyerPage=1`,
  title: `Titolo ${id}`,
  validity: 'Scade domenica',
  distance: '300 m',
  ...extra,
});

const lidl: Flyer = { name: 'Lidl', slug: 'lidl', imageUrl: '', category: iper };
const coop: Flyer = { name: 'Coop', slug: 'coop', imageUrl: '', category: iper };

const found = (flyers: Flyer[], readCategories = ['iper-e-super']): FoundFlyers => ({
  flyers,
  readCategories,
  errors: [],
});

describeWithTestDb('volantini: flyer store', () => {
  let now = new Date(T);
  let store: FlyerStore;
  const db = () => testDb();

  beforeEach(async () => {
    await resetCommonTables(db());
    now = new Date(T);
    store = createFlyerStore(db(), () => now);
  });

  const rows = () => db().select().from(schema.volantiniFlyers);
  const links = () => db().select().from(schema.volantiniPlaceFlyers);

  it('una scansione salva i volantini e li collega alla località con la distanza', async () => {
    await store.saveScan({
      placeKey: 'a',
      retailers: [lidl],
      found: found([flyer('lidl', 1)]),
    });
    const list = await store.listForPlace('a', [lidl]);
    expect(list.scannedAt).toBe(T.replace('Z', '.000Z'));
    expect(list.flyers).toMatchObject([
      {
        retailerSlug: 'lidl',
        retailerName: 'Lidl',
        title: 'Titolo 1',
        validity: 'Scade domenica',
        distance: '300 m',
        status: 'idle',
        pagesRead: 0,
        pagesTotal: null,
        expiresOn: null,
        expired: false,
      },
    ]);
  });

  it('stesso volantino con sp diverso o da due località: una riga sola, salvata senza sp', async () => {
    const a = flyer('lidl', 1, { url: `${flyer('lidl', 1).url}&sp=5` });
    const b = flyer('lidl', 1, { url: `${flyer('lidl', 1).url}&sp=9`, distance: '1.1 km' });
    await store.saveScan({ placeKey: 'a', retailers: [lidl], found: found([a]) });
    await store.saveScan({ placeKey: 'b', retailers: [lidl], found: found([b]) });
    const all = await rows();
    expect(all).toHaveLength(1);
    expect(all[0]?.url).not.toContain('sp=');
    expect(await links()).toHaveLength(2);
    expect((await store.listForPlace('b', [lidl])).flyers[0]?.distance).toBe('1.1 km');
  });

  it('una scheda senza flyerId si salta', async () => {
    await store.saveScan({
      placeKey: 'a',
      retailers: [lidl],
      found: found([flyer('lidl', 1, { url: 'https://www.doveconviene.it/x' })]),
    });
    expect(await rows()).toHaveLength(0);
  });

  it('una nuova scansione toglie solo i collegamenti delle insegne scansionate; il volantino resta', async () => {
    await store.saveScan({
      placeKey: 'a',
      retailers: [lidl, coop],
      found: found([flyer('lidl', 1), flyer('coop', 2)]),
    });
    const [lidlRow] = await db()
      .select()
      .from(schema.volantiniFlyers)
      .where(eq(schema.volantiniFlyers.dcFlyerId, '1'));
    await db()
      .insert(schema.volantiniFlyerProducts)
      .values({ flyerId: lidlRow?.id as string, page: 1, position: 0, name: 'Latte' });

    await store.saveScan({ placeKey: 'a', retailers: [lidl], found: found([]) });

    expect((await store.listForPlace('a', [lidl, coop])).flyers.map((f) => f.retailerSlug)).toEqual(
      ['coop'],
    );
    expect(await rows()).toHaveLength(2);
    expect(await db().select().from(schema.volantiniFlyerProducts)).toHaveLength(1);
  });

  it('una categoria non letta non toglie i volantini delle sue insegne', async () => {
    await store.saveScan({ placeKey: 'a', retailers: [lidl], found: found([flyer('lidl', 1)]) });
    await store.saveScan({
      placeKey: 'a',
      retailers: [lidl],
      found: found([], [discount.url.split('/').pop() as string]),
    });
    expect((await store.listForPlace('a', [lidl])).flyers).toHaveLength(1);
  });

  it('la scansione non tocca stato, pagine e prodotti di un volantino scaricato', async () => {
    await store.saveScan({ placeKey: 'a', retailers: [lidl], found: found([flyer('lidl', 1)]) });
    const [row] = await rows();
    await db()
      .update(schema.volantiniFlyers)
      .set({
        status: 'downloaded',
        pagesRead: 3,
        pagesTotal: 3,
        expiresOn: '2026-12-20',
        publicationId: 'pub1',
      })
      .where(eq(schema.volantiniFlyers.id, row?.id as string));
    await db()
      .insert(schema.volantiniFlyerProducts)
      .values({ flyerId: row?.id as string, page: 1, position: 0, name: 'Latte', price: 1 });

    await store.saveScan({
      placeKey: 'a',
      retailers: [lidl],
      found: found([flyer('lidl', 1, { title: 'Nuovo titolo' })]),
    });

    const [after] = await rows();
    expect(after).toMatchObject({
      title: 'Nuovo titolo',
      status: 'downloaded',
      pagesRead: 3,
      pagesTotal: 3,
      expiresOn: '2026-12-20',
      publicationId: 'pub1',
    });
    expect(await db().select().from(schema.volantiniFlyerProducts)).toHaveLength(1);
  });

  it("elenco: solo le insegne del preset; scaduto calcolato all'ora italiana", async () => {
    await store.saveScan({
      placeKey: 'a',
      retailers: [lidl, coop],
      found: found([flyer('lidl', 1), flyer('coop', 2), flyer('coop', 3)]),
    });
    // 2026-12-13T10:00Z = 11:00 a Roma: oggi è 2026-12-13.
    for (const [id, expiresOn] of [
      ['1', '2026-12-12'],
      ['2', '2026-12-13'],
    ] as const) {
      await db()
        .update(schema.volantiniFlyers)
        .set({ expiresOn })
        .where(eq(schema.volantiniFlyers.dcFlyerId, id));
    }
    const list = await store.listForPlace('a', [lidl, coop]);
    const expired = Object.fromEntries(list.flyers.map((f) => [f.title, f.expired]));
    expect(expired).toEqual({ 'Titolo 1': true, 'Titolo 2': false, 'Titolo 3': false });
    expect((await store.listForPlace('a', [coop])).flyers.map((f) => f.retailerSlug)).toEqual([
      'coop',
      'coop',
    ]);
  });

  it('pulizia: 7 giorni dopo la scadenza, con prodotti e collegamenti', async () => {
    await store.saveScan({ placeKey: 'a', retailers: [lidl], found: found([flyer('lidl', 1)]) });
    const [row] = await rows();
    await db()
      .update(schema.volantiniFlyers)
      .set({ expiresOn: '2026-12-16', lastSeenAt: new Date('2026-12-01T00:00:00Z') })
      .where(eq(schema.volantiniFlyers.id, row?.id as string));
    await db()
      .insert(schema.volantiniFlyerProducts)
      .values({ flyerId: row?.id as string, page: 1, position: 0, name: 'Latte' });

    now = new Date('2026-12-23T11:00:00Z'); // 12:00 a Roma
    expect(await store.deleteExpired()).toBe(0);
    expect(await rows()).toHaveLength(1);

    now = new Date('2026-12-24T11:00:00Z');
    expect(await store.deleteExpired()).toBe(1);
    expect(await rows()).toHaveLength(0);
    expect(await db().select().from(schema.volantiniFlyerProducts)).toHaveLength(0);
    expect(await links()).toHaveLength(0);
  });

  it("pulizia: senza scadenza, 7 giorni dopo l'ultima scansione", async () => {
    await store.saveScan({
      placeKey: 'a',
      retailers: [lidl, coop],
      found: found([flyer('lidl', 1), flyer('coop', 2)]),
    });
    const day = 24 * 60 * 60 * 1000;
    for (const [id, days] of [
      ['1', 8],
      ['2', 6],
    ] as const) {
      await db()
        .update(schema.volantiniFlyers)
        .set({ lastSeenAt: new Date(now.getTime() - days * day) })
        .where(eq(schema.volantiniFlyers.dcFlyerId, id));
    }
    expect(await store.deleteExpired()).toBe(1);
    expect((await rows()).map((r) => r.dcFlyerId)).toEqual(['2']);
  });
});
