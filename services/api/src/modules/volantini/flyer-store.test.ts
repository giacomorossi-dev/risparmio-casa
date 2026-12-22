import { schema } from '@rc/db';
import { CATEGORIES, type Flyer } from '@rc/dc/model';
import type { FoundFlyers } from '@rc/dc/server';
import { eq } from 'drizzle-orm';
import { beforeEach, expect, it } from 'vitest';

import { describeWithTestDb, newTestUser, resetCommonTables, testDb } from '../../test/db.ts';
import { createFlyerStore, type FlyerStore } from './flyer-store.ts';
import { savePresets } from './user-data.ts';

const preset = (retailers: string[]) => ({
  id: 'p',
  name: 'Spesa',
  retailers,
  products: [{ name: 'latte' }],
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_000,
});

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
    const scannedAt = await store.saveScan({
      placeKey: 'a',
      retailers: [lidl],
      found: found([flyer('lidl', 1)]),
    });
    expect(scannedAt).toBe(T.replace('Z', '.000Z'));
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

  it('listForPlace conta i prodotti salvati di ogni volantino', async () => {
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
      .values(
        ['Latte', 'Pane', 'Uova'].map((name, position) => ({
          flyerId: lidlRow?.id as string,
          page: 1,
          position,
          name,
        })),
      );
    const list = await store.listForPlace('a', [lidl, coop]);
    expect(Object.fromEntries(list.flyers.map((f) => [f.retailerSlug, f.productCount]))).toEqual({
      lidl: 3,
      coop: 0,
    });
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

  it('toQueue: i nuovi e quelli in errore, non gli annullati a mano, gli scaduti, i letti, quelli in coda né quelli di altre insegne', async () => {
    await store.saveScan({
      placeKey: 'a',
      retailers: [lidl, coop],
      found: found([1, 2, 3, 4, 5, 6].map((n) => flyer('lidl', n)).concat(flyer('coop', 7))),
    });
    const { flyers } = await store.listForPlace('a', [lidl, coop]);
    const idOf = (n: number) => flyers.find((f) => f.title === `Titolo ${n}`)?.id ?? '';
    const set = (n: number, values: Partial<typeof schema.volantiniFlyers.$inferInsert>) =>
      db()
        .update(schema.volantiniFlyers)
        .set(values)
        .where(eq(schema.volantiniFlyers.id, idOf(n)));
    await set(2, { status: 'error', error: 'rete' });
    await set(3, { cancelledAt: now });
    await set(4, { expiresOn: '2026-12-01' });
    await set(5, { status: 'downloaded' });
    await set(6, { status: 'queued' });
    const user = await newTestUser(db());
    await savePresets(db(), user, [preset(['lidl'])]);
    expect(await store.toQueue('a', [lidl], user)).toEqual([idOf(1), idOf(2)]);
  });

  it("toQueue: non le insegne che nessun preset dell'utente usa più", async () => {
    await store.saveScan({
      placeKey: 'a',
      retailers: [lidl, coop],
      found: found([flyer('lidl', 1), flyer('coop', 2)]),
    });
    const user = await newTestUser(db());
    // Lidl è appena uscita dai preset (la ricerca era già partita con lei).
    await savePresets(db(), user, [preset(['coop'])]);
    const { flyers } = await store.listForPlace('a', [coop]);
    expect(await store.toQueue('a', [lidl, coop], user)).toEqual(flyers.map((f) => f.id));
  });

  it('listForPlace dice quali sono annullati a mano', async () => {
    await store.saveScan({
      placeKey: 'a',
      retailers: [lidl],
      found: found([flyer('lidl', 1), flyer('lidl', 2)]),
    });
    await db()
      .update(schema.volantiniFlyers)
      .set({ cancelledAt: now })
      .where(eq(schema.volantiniFlyers.dcFlyerId, '1'));
    const list = await store.listForPlace('a', [lidl]);
    expect(Object.fromEntries(list.flyers.map((f) => [f.title, f.cancelled]))).toEqual({
      'Titolo 1': true,
      'Titolo 2': false,
    });
  });

  it('listForPlace espone skippedFromPage', async () => {
    await store.saveScan({
      placeKey: 'a',
      retailers: [lidl],
      found: found([flyer('lidl', 1), flyer('lidl', 2)]),
    });
    await db()
      .update(schema.volantiniFlyers)
      .set({ status: 'downloaded', skippedFromPage: 3 })
      .where(eq(schema.volantiniFlyers.dcFlyerId, '1'));
    const list = await store.listForPlace('a', [lidl]);
    expect(Object.fromEntries(list.flyers.map((f) => [f.title, f.skippedFromPage]))).toEqual({
      'Titolo 1': 3,
      'Titolo 2': null,
    });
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

  /** Segna un volantino (per dcFlyerId) come scaricato e gli mette i prodotti [nome, prezzo]. */
  const download = async (
    dcFlyerId: string,
    products: [string, number | null][],
    set: Partial<typeof schema.volantiniFlyers.$inferInsert> = { status: 'downloaded' },
  ) => {
    const [row] = await db()
      .update(schema.volantiniFlyers)
      .set(set)
      .where(eq(schema.volantiniFlyers.dcFlyerId, dcFlyerId))
      .returning({ id: schema.volantiniFlyers.id });
    if (products.length === 0) return;
    await db()
      .insert(schema.volantiniFlyerProducts)
      .values(
        products.map(([name, price], i) => ({
          flyerId: row?.id as string,
          page: i + 1,
          position: 0,
          name,
          price,
        })),
      );
  };
  const names = (r: { flyers: Flyer[] }) =>
    r.flyers.map((f) => [f.title, (f.products ?? []).map((p) => p.name)]);

  it('cerca solo nei volantini scaricati della località e delle insegne del preset', async () => {
    await store.saveScan({
      placeKey: 'a',
      retailers: [lidl, coop],
      found: found([flyer('lidl', 1), flyer('coop', 3), flyer('lidl', 4)]),
    });
    await store.saveScan({ placeKey: 'b', retailers: [lidl], found: found([flyer('lidl', 2)]) });
    await download('1', [['Latte intero', 1]]);
    await download('2', [['Latte intero', 1]]);
    await download('3', [['Latte intero', 1]]);
    await download('4', [['Latte intero', 1]], { status: 'idle', pagesRead: 2 });

    const result = await store.search('a', [lidl], [{ name: 'latte' }]);
    expect(names(result)).toEqual([['Titolo 1', ['Latte intero']]]);
    expect(result.notDownloaded).toBe(1);
  });

  it('tutte le parole in qualunque ordine, senza maiuscole e accenti; prezzo massimo sul prezzo finale', async () => {
    await store.saveScan({ placeKey: 'a', retailers: [lidl], found: found([flyer('lidl', 1)]) });
    await download('1', [
      ['Pizza Buitoni Margherita', 1.29],
      ['Pizza Margherita Surgelata', 0.99],
      ['Pizza Margherita Senza Prezzo', null],
      ['Pizza Diavola', 0.5],
      ['Caffè Qualità', 2],
    ]);

    const all = await store.search('a', [lidl], [{ name: 'MARGHERITA pizza' }]);
    expect(names(all)).toEqual([
      [
        'Titolo 1',
        ['Pizza Buitoni Margherita', 'Pizza Margherita Surgelata', 'Pizza Margherita Senza Prezzo'],
      ],
    ]);
    const cheap = await store.search('a', [lidl], [{ name: 'pizza margherita', maxPrice: 1 }]);
    expect(names(cheap)).toEqual([['Titolo 1', ['Pizza Margherita Surgelata']]]);
    const accent = await store.search('a', [lidl], [{ name: 'qualita caffe' }]);
    expect(names(accent)).toEqual([['Titolo 1', ['Caffè Qualità']]]);
  });

  it("cerca con le regole: dall'inizio delle parole, con le esclusioni, col nome della regola", async () => {
    await store.saveScan({ placeKey: 'a', retailers: [lidl], found: found([flyer('lidl', 1)]) });
    await download('1', [
      ['Pizza Buitoni Margherita', 1.29],
      ['Pizza Cameo Margherita', 1.49],
      ['Calzone surgelato', 2],
      ['Gelato Algida', 3],
    ]);
    const pizze = await store.search(
      'a',
      [lidl],
      [{ name: 'pizze', expression: 'pizza -buitoni' }],
    );
    expect(pizze.flyers[0]?.products).toEqual([
      { name: 'Pizza Cameo Margherita', imageUrl: null, price: 1.49, page: 2, query: 'pizze' },
    ]);
    const gelato = await store.search('a', [lidl], [{ name: 'gelato' }]);
    expect(names(gelato)).toEqual([['Titolo 1', ['Gelato Algida']]]);
  });

  it('ogni prodotto ha la sua pagina e la query; validUntil è la scadenza', async () => {
    await store.saveScan({ placeKey: 'a', retailers: [lidl], found: found([flyer('lidl', 1)]) });
    await download(
      '1',
      [
        ['Pasta', 1],
        ['Latte', 1],
        ['Pasta integrale', 2],
      ],
      {
        status: 'downloaded',
        expiresOn: '2026-12-20',
      },
    );

    const [first] = (await store.search('a', [lidl], [{ name: 'Pasta' }, { name: 'latte' }]))
      .flyers;
    expect(first).toMatchObject({
      name: 'Lidl',
      slug: 'lidl',
      title: 'Titolo 1',
      validity: 'Scade domenica',
      distance: '300 m',
      imageUrl: 'https://img.test/1.jpg',
      validUntil: '2026-12-20',
      category: { name: iper.name },
    });
    expect(first?.url).toContain('flyerId=1');
    expect(first?.products).toEqual([
      { name: 'Pasta', imageUrl: null, price: 1, page: 1, query: 'Pasta' },
      { name: 'Latte', imageUrl: null, price: 1, page: 2, query: 'latte' },
      { name: 'Pasta integrale', imageUrl: null, price: 2, page: 3, query: 'Pasta' },
    ]);
  });

  it('un volantino senza risultati resta nella lista', async () => {
    await store.saveScan({ placeKey: 'a', retailers: [lidl], found: found([flyer('lidl', 1)]) });
    await download('1', [['Latte', 1]]);
    const result = await store.search('a', [lidl], [{ name: 'tonno' }]);
    expect(names(result)).toEqual([['Titolo 1', []]]);
  });

  it('gli scaduti scaricati entrano; i non scaricati si contano senza gli scaduti', async () => {
    await store.saveScan({
      placeKey: 'a',
      retailers: [lidl],
      found: found([1, 2, 3, 4, 5, 6, 7].map((i) => flyer('lidl', i))),
    });
    const past = '2026-12-12';
    await download('1', [['Latte', 1]], { status: 'downloaded', expiresOn: past });
    await download('2', [], { status: 'idle' });
    await download('3', [], { status: 'queued' });
    await download('4', [], { status: 'error', error: 'boom' });
    await download('5', [], { status: 'idle', expiresOn: past });
    await download('6', [], { status: 'queued', expiresOn: past });
    await download('7', [], { status: 'error', expiresOn: past });

    const result = await store.search('a', [lidl], [{ name: 'latte' }]);
    expect(names(result)).toEqual([['Titolo 1', ['Latte']]]);
    expect(result.notDownloaded).toBe(3);
  });

  it('senza volantini scaricati: nessun risultato', async () => {
    expect(await store.search('a', [lidl], [{ name: 'latte' }])).toEqual({
      flyers: [],
      notDownloaded: 0,
    });
  });
});
