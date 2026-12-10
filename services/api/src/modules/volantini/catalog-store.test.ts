import { type Database, schema } from '@rc/db';
import type { BuildState, CatalogEntry } from '@rc/dc/server';
import { beforeAll, beforeEach, expect, it } from 'vitest';

import { describeWithTestDb, resetCommonTables, testDb } from '../../test/db.ts';
import { type CatalogStore, createCatalogStore } from './catalog-store.ts';

const entries = (n: number): CatalogEntry[] =>
  Array.from({ length: n }, (_, i) => ({
    name: `R${i}`,
    slug: `r${i}`,
    imageUrl: '',
    categorySlug: 'iper-e-super',
    kind: 'store',
  }));

const DAY = 24 * 60 * 60 * 1000;

const stateAt = (startedAt: Date): BuildState => ({
  startedAt: startedAt.toISOString(),
  pages: { r1: '/r1' },
  read: [],
  found: {},
  kinds: {},
  unreachable: 0,
});

async function idle(store: CatalogStore) {
  for (let i = 0; i < 200 && (await store.getStatus()).building; i++)
    await new Promise((r) => setTimeout(r, 5));
}

describeWithTestDb('volantini: elenco insegne nel DB', () => {
  // Preso in beforeAll, non qui: il corpo del describe gira anche quando i test
  // si saltano, e senza TEST_DATABASE_URL testDb() lancia.
  let db: Database;
  beforeAll(() => {
    db = testDb();
  });
  beforeEach(() => resetCommonTables(db));

  /** Un elenco già nel DB, aggiornato `ago` ms fa. */
  const seed = async (n: number, ago = 0) => {
    const store = createCatalogStore(db);
    await store.importList(entries(n), new Date(Date.now() - ago).toISOString());
  };

  it("un elenco nuovo molto più corto non sostituisce l'attuale", async () => {
    await seed(100);
    const store = createCatalogStore(db, async () => entries(50));
    await store.update();
    await idle(store);
    expect(await store.getCatalog()).toHaveLength(100);
    expect((await store.getStatus()).error).toContain('tengo quello attuale');
  });

  it('un elenco simile lo sostituisce', async () => {
    await seed(100, DAY);
    const store = createCatalogStore(db, async () => entries(90));
    const before = (await store.getStatus()).updatedAt;
    await store.update();
    await idle(store);
    expect(await store.getCatalog()).toHaveLength(90);
    const status = await store.getStatus();
    expect(status.updatedAt).not.toBe(before);
    expect(status.count).toBe(90);
    expect(status.error).toBeNull();
  });

  it('riprende dopo un riavvio il parziale salvato nel DB', async () => {
    const saved = stateAt(new Date());
    const first = createCatalogStore(db, async (options) => {
      await options?.onCheckpoint?.(saved);
      throw new Error('riavvio');
    });
    await first.update();
    await idle(first);
    expect((await first.getStatus()).error).toBe('riavvio');

    const resumes: unknown[] = [];
    const second = createCatalogStore(db, async (options) => {
      resumes.push(options?.resume);
      return entries(5);
    });
    await second.update();
    await idle(second);
    expect(resumes).toEqual([saved]);
    // Salvato l'elenco, il parziale non serve più.
    const [row] = await db.select().from(schema.volantiniCatalogState);
    expect(row?.partial).toBeNull();
  });

  it('un parziale più vecchio di 2 giorni riparte da zero', async () => {
    const old = createCatalogStore(db, async (options) => {
      await options?.onCheckpoint?.(stateAt(new Date(Date.now() - 3 * DAY)));
      throw new Error('riavvio');
    });
    await old.update();
    await idle(old);

    const resumes: unknown[] = [];
    const store = createCatalogStore(db, async (options) => {
      resumes.push(options?.resume);
      return entries(5);
    });
    await store.update();
    await idle(store);
    expect(resumes).toEqual([null]);
  });

  it("se il salvataggio fallisce a metà l'elenco vecchio resta", async () => {
    await seed(10);
    const store = createCatalogStore(db, async () => [
      ...entries(9),
      { ...entries(10)[9], name: 'doppione', slug: 'r0' } as CatalogEntry,
    ]);
    await store.update();
    await idle(store);
    expect(await store.getCatalog()).toHaveLength(10);
    expect((await store.getCatalog()).map((r) => r.name)).not.toContain('doppione');
    expect((await store.getStatus()).error).not.toBeNull();
  });

  it("importList: un file più vecchio dell'elenco nel DB non lo sostituisce", async () => {
    await seed(10);
    const store = createCatalogStore(db);
    const result = await store.importList(entries(3), new Date(Date.now() - DAY).toISOString());
    expect(result).toBe('older');
    expect(await store.getCatalog()).toHaveLength(10);
  });

  it('una costruzione alla volta', async () => {
    let calls = 0;
    const store = createCatalogStore(db, async () => {
      calls += 1;
      await new Promise((r) => setTimeout(r, 20));
      return entries(5);
    });
    await Promise.all([store.update(), store.update()]);
    await idle(store);
    expect(calls).toBe(1);
  });

  it("startAutoUpdate aggiorna l'elenco vecchio e si può fermare", async () => {
    await seed(10, 8 * DAY);
    let calls = 0;
    const store = createCatalogStore(db, async () => {
      calls += 1;
      return entries(10);
    });
    const stop = store.startAutoUpdate();
    await new Promise((r) => setTimeout(r, 50));
    await idle(store);
    stop();
    expect(calls).toBe(1);
    expect((await store.getStatus()).updatedAt).not.toBeNull();
  });
});
