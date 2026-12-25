// L'archivio della coda: volantino saltato, Leggi comunque e spunta "solo spesa".
import { type NewVolantiniFlyer, schema } from '@rc/db';
import { eq } from 'drizzle-orm';
import { beforeEach, expect, it } from 'vitest';

import { describeWithTestDb, resetCommonTables, testDb } from '../../test/db.ts';
import { createDownloadStore, type DownloadStore } from './download-store.ts';

const { volantiniFlyers, volantiniFlyerProducts, volantiniDownloadSettings } = schema;

const NOW = new Date('2026-12-20T10:00:00Z');

describeWithTestDb('volantini: archivio della coda', () => {
  const db = () => testDb();
  let store: DownloadStore;

  beforeEach(async () => {
    await resetCommonTables(db());
    store = createDownloadStore(db(), () => NOW);
  });

  const insertFlyer = async (key: string, extra: Partial<NewVolantiniFlyer> = {}) => {
    const [row] = await db()
      .insert(volantiniFlyers)
      .values({
        dcFlyerId: key,
        url: `https://dc.test/volantino/${key}`,
        retailerName: `Insegna ${key}`,
        imageUrl: `https://img.test/${key}/copertina.jpg`,
        categorySlug: 'iper-e-super',
        ...extra,
      })
      .returning({ id: volantiniFlyers.id });
    if (!row) throw new Error('volantino di prova non inserito');
    return row.id;
  };

  const flyerRow = async (id: string) => {
    const [row] = await db().select().from(volantiniFlyers).where(eq(volantiniFlyers.id, id));
    if (!row) throw new Error('volantino sparito');
    return row;
  };

  const productCount = async (id: string) =>
    (
      await db()
        .select({ id: volantiniFlyerProducts.id })
        .from(volantiniFlyerProducts)
        .where(eq(volantiniFlyerProducts.flyerId, id))
    ).length;

  /** Un volantino saltato da pag. 3, con i prodotti delle pagine 1 e 2. */
  const insertSkipped = async (key: string, extra: Partial<NewVolantiniFlyer> = {}) => {
    const id = await insertFlyer(key, {
      status: 'downloaded',
      skippedFromPage: 3,
      pagesRead: 4,
      pagesTotal: 10,
      ...extra,
    });
    await db()
      .insert(volantiniFlyerProducts)
      .values([
        { flyerId: id, page: 1, position: 1, name: 'Pasta 500 g', price: 0.99 },
        { flyerId: id, page: 2, position: 1, name: 'Latte 1 l', price: 1.29 },
      ]);
    return id;
  };

  it('skip: da downloading a downloaded con la pagina del salto; niente se non è più downloading', async () => {
    const reading = await insertFlyer('A', { status: 'downloading', pagesRead: 4 });
    await store.skip(reading, 3);
    expect(await flyerRow(reading)).toMatchObject({
      status: 'downloaded',
      skippedFromPage: 3,
      readAll: false,
      downloadedAt: NOW,
    });

    const cancelled = await insertFlyer('B', { status: 'idle', pagesRead: 4 });
    await store.skip(cancelled, 3);
    expect(await flyerRow(cancelled)).toMatchObject({ status: 'idle', skippedFromPage: null });
  });

  it('readAll: un saltato non scaduto torna in coda dalla pagina 1 con read_all', async () => {
    const id = await insertSkipped('A', { expiresOn: '2026-12-24' });
    await store.readAll(id);
    expect(await flyerRow(id)).toMatchObject({
      status: 'queued',
      pagesRead: 0,
      readAll: true,
      skippedFromPage: 3,
      queuedAt: NOW,
      error: null,
    });
    expect(await productCount(id)).toBe(2);
    expect(await store.next()).toMatchObject({ id, pagesRead: 0, readAll: true });
  });

  it('readAll: un letto senza prodotti (Rileggi) torna in coda dalla pagina 1 con read_all', async () => {
    const id = await insertFlyer('A', { status: 'downloaded', pagesRead: 6, pagesTotal: 6 });
    await store.readAll(id);
    expect(await flyerRow(id)).toMatchObject({
      status: 'queued',
      pagesRead: 0,
      readAll: true,
      skippedFromPage: null,
      queuedAt: NOW,
    });
    expect(await store.next()).toMatchObject({ id, pagesRead: 0, readAll: true });
  });

  it('readAll: niente su un letto con prodotti, uno scaduto o uno già in coda', async () => {
    const plain = await insertFlyer('A', { status: 'downloaded', pagesRead: 5 });
    await db()
      .insert(volantiniFlyerProducts)
      .values({ flyerId: plain, page: 1, position: 1, name: 'Pasta 500 g', price: 0.99 });
    const expired = await insertSkipped('B', { expiresOn: '2026-12-19' });
    const queued = await insertFlyer('C', { status: 'queued', pagesRead: 2, skippedFromPage: 3 });
    for (const id of [plain, expired, queued]) await store.readAll(id);
    expect(await flyerRow(plain)).toMatchObject({
      status: 'downloaded',
      pagesRead: 5,
      readAll: false,
    });
    expect(await flyerRow(expired)).toMatchObject({
      status: 'downloaded',
      pagesRead: 4,
      readAll: false,
    });
    expect(await flyerRow(queued)).toMatchObject({
      status: 'queued',
      pagesRead: 2,
      readAll: false,
    });
  });

  it('cancel durante una rilettura: torna saltato coi prodotti; un Annulla normale va a idle', async () => {
    const rereading = await insertSkipped('A');
    await store.readAll(rereading);
    await store.next();
    await store.cancel(rereading);
    expect(await flyerRow(rereading)).toMatchObject({
      status: 'downloaded',
      skippedFromPage: 3,
      readAll: false,
    });
    expect(await productCount(rereading)).toBe(2);

    const normal = await insertFlyer('B', { status: 'queued' });
    await store.cancel(normal);
    expect(await flyerRow(normal)).toMatchObject({ status: 'idle', readAll: false });
  });

  it('cancel durante un Rileggi già partito: da leggere (annullato), con le pagine lette', async () => {
    const id = await insertFlyer('A', { status: 'downloaded', pagesRead: 10, pagesTotal: 10 });
    await store.readAll(id);
    await store.next();
    await store.savePage(id, 2, 4, [{ name: 'Pasta 500 g', price: 0.99 }]);
    await store.cancel(id);
    // Né "letto" (mancano le pagine 5-10) né senza modo di finirlo: Leggi riprende da pag. 5.
    expect(await flyerRow(id)).toMatchObject({
      status: 'idle',
      pagesRead: 4,
      readAll: false,
      cancelledAt: NOW,
    });
  });

  it('cancel di un Rileggi ancora in coda: torna letto senza prodotti', async () => {
    const id = await insertFlyer('A', { status: 'downloaded', pagesRead: 10, pagesTotal: 10 });
    await store.readAll(id);
    await store.cancel(id);
    expect(await flyerRow(id)).toMatchObject({ status: 'downloaded', readAll: false });
  });

  it('annullare segna il volantino come annullato a mano', async () => {
    const id = await insertFlyer('a', { status: 'queued' });
    await store.cancel(id);
    expect(await flyerRow(id)).toMatchObject({ status: 'idle', cancelledAt: NOW });
  });

  it('leggerlo a mano toglie il segno', async () => {
    const id = await insertFlyer('a', { cancelledAt: NOW });
    await store.enqueue([id]);
    expect(await flyerRow(id)).toMatchObject({ status: 'queued', cancelledAt: null });
  });

  it('activity: il volantino in lettura e quanti ne aspettano, di qualunque località', async () => {
    expect(await store.activity()).toEqual({ reading: null, waiting: 0 });
    await insertFlyer('a', { status: 'queued' });
    await insertFlyer('b', { status: 'queued' });
    await insertFlyer('c', {
      status: 'downloading',
      title: 'Natale',
      pagesRead: 3,
      pagesTotal: 10,
    });
    await insertFlyer('d', { status: 'downloaded' });
    expect(await store.activity()).toEqual({
      reading: { retailerName: 'Insegna c', title: 'Natale', pagesRead: 3, pagesTotal: 10 },
      waiting: 2,
    });
  });

  it('dequeueRetailers toglie dalla coda solo i volantini non iniziati di quelle insegne', async () => {
    const queued = await insertFlyer('a', { status: 'queued', retailerSlug: 'conad' });
    const reading = await insertFlyer('b', { status: 'downloading', retailerSlug: 'conad' });
    const other = await insertFlyer('c', { status: 'queued', retailerSlug: 'lidl' });
    const rereading = await insertSkipped('d', {
      status: 'queued',
      retailerSlug: 'conad',
      readAll: true,
    });
    await store.dequeueRetailers(['conad']);
    expect(await flyerRow(queued)).toMatchObject({ status: 'idle', cancelledAt: null });
    expect((await flyerRow(reading)).status).toBe('downloading');
    expect((await flyerRow(other)).status).toBe('queued');
    expect(await flyerRow(rereading)).toMatchObject({ status: 'downloaded', readAll: false });
  });

  it('requeueInterrupted tiene read_all', async () => {
    const id = await insertSkipped('A');
    await store.readAll(id);
    await store.next();
    await store.requeueInterrupted();
    expect(await flyerRow(id)).toMatchObject({ status: 'queued', readAll: true });
  });

  it('finish dopo una rilettura: scaricato normale, skipped_from_page null', async () => {
    const id = await insertSkipped('A');
    await store.readAll(id);
    await store.next();
    await store.finish(id);
    expect(await flyerRow(id)).toMatchObject({
      status: 'downloaded',
      skippedFromPage: null,
      readAll: false,
    });
  });

  it('hasProducts: false senza prodotti, true con almeno un prodotto', async () => {
    const id = await insertFlyer('A');
    expect(await store.hasProducts(id)).toBe(false);
    await db()
      .insert(volantiniFlyerProducts)
      .values({ flyerId: id, page: 1, position: 1, name: 'Latte', price: 1.19 });
    expect(await store.hasProducts(id)).toBe(true);
  });

  it('onlyGroceries: senza riga true; setOnlyGroceries e setLevel non si toccano a vicenda', async () => {
    expect(await store.onlyGroceries()).toBe(true);
    await store.setOnlyGroceries(false);
    expect(await store.onlyGroceries()).toBe(false);
    await store.setLevel('low');
    expect(await store.onlyGroceries()).toBe(false);
    await store.setOnlyGroceries(true);
    expect(await store.level()).toBe('low');
    expect(await db().select().from(volantiniDownloadSettings)).toHaveLength(1);
  });
});
