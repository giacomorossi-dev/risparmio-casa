import { schema } from '@rc/db';
import { CATEGORIES, type Flyer, type Place, type Preset, type Retailer } from '@rc/dc/model';
import type { NearbyFlyers } from '@rc/dc/server';
import { eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it, type Mock, vi } from 'vitest';

import { describeWithTestDb, newTestUser, resetCommonTables, testDb } from '../../test/db.ts';
import { type AutoScan, createAutoScan, dueToRun } from './auto-scan.ts';
import { createAutoScanStore } from './auto-scan-store.ts';
import { createFlyerStore } from './flyer-store.ts';
import { savePresets, saveSettings } from './user-data.ts';

const iper = CATEGORIES[0] as (typeof CATEGORIES)[number];
const NONE = { ranAt: null, succeededAt: null, queued: 0, errors: [] };

describe('dueToRun', () => {
  const now = new Date('2026-12-20T10:00:00Z'); // ultima mezzanotte: 2026-12-19T23:00Z
  const before = '2026-12-19T22:30:00.000Z';
  const after = '2026-12-19T23:03:00.000Z';

  it("all'avvio: sì se l'ultima riuscita è di prima dell'ultima mezzanotte", () => {
    expect(dueToRun({ ...NONE, ranAt: after, succeededAt: before }, 'startup', now)).toBe(true);
  });
  it("all'avvio: no se è riuscita dopo l'ultima mezzanotte", () => {
    expect(dueToRun({ ...NONE, ranAt: after, succeededAt: after }, 'startup', now)).toBe(false);
  });
  it('ogni 5 minuti: no se ha già girato dopo mezzanotte, anche se non è riuscita', () => {
    expect(dueToRun({ ...NONE, ranAt: after, succeededAt: before }, 'tick', now)).toBe(false);
  });
  it('mai girata: sì', () => {
    expect(dueToRun(NONE, 'startup', now)).toBe(true);
    expect(dueToRun(NONE, 'tick', now)).toBe(true);
  });
});

const RIMINI: Place = { name: 'Rimini', zip: '47921', lat: 44.06, lng: 12.57 };
const retailer = (slug: string, name: string): Retailer => ({
  name,
  slug,
  imageUrl: '',
  category: iper,
});
const CATALOG = [retailer('lidl', 'Lidl'), retailer('coop', 'Coop')];
const card = (slug: string, id: number): Flyer => ({
  name: slug === 'lidl' ? 'Lidl' : 'Coop',
  slug,
  imageUrl: `https://img.test/${id}.jpg`,
  category: iper,
  url: `https://www.doveconviene.it/iper-e-super/${slug}/volantino/x?flyerId=${id}&flyerPage=1`,
  title: `Titolo ${id}`,
  validity: 'Scade domenica',
  distance: '300 m',
});
const preset = (id: string, retailers: string[]): Preset => ({
  id,
  name: id,
  retailers,
  products: [{ name: 'latte' }],
  createdAt: Date.parse('2026-12-01T10:00:00Z'),
  updatedAt: Date.parse('2026-12-01T10:00:00Z'),
});

describeWithTestDb('volantini: ricerca automatica', () => {
  const db = () => testDb();
  let now: Date;
  let user: string;
  let cards: Flyer[];
  let nearby: Mock<NearbyFlyers>;
  let enqueue: Mock<(ids: string[]) => Promise<void>>;
  let auto: AutoScan;
  const store = () => createAutoScanStore(db());

  beforeEach(async () => {
    await resetCommonTables(db());
    now = new Date('2026-12-20T10:00:00Z');
    user = await newTestUser(db());
    cards = [card('lidl', 1), card('lidl', 2), card('lidl', 3), card('lidl', 4), card('coop', 7)];
    nearby = vi.fn<NearbyFlyers>(async () => cards);
    enqueue = vi.fn<(ids: string[]) => Promise<void>>(async () => {});
    auto = createAutoScan({
      db: db(),
      userId: async () => user,
      catalog: { getCatalog: async () => CATALOG },
      flyers: createFlyerStore(db(), () => now),
      queue: { enqueue },
      nearbyFlyers: nearby,
      store: store(),
      now: () => now,
    });
  });

  const idOf = async (n: number) => {
    const [row] = await db()
      .select({ id: schema.volantiniFlyers.id })
      .from(schema.volantiniFlyers)
      .where(eq(schema.volantiniFlyers.title, `Titolo ${n}`));
    return row?.id ?? '';
  };
  const set = async (n: number, values: Partial<typeof schema.volantiniFlyers.$inferInsert>) =>
    db()
      .update(schema.volantiniFlyers)
      .set(values)
      .where(eq(schema.volantiniFlyers.id, await idOf(n)));

  it('senza località non fa niente e non registra', async () => {
    await savePresets(db(), user, [preset('p', ['lidl'])]);
    await auto.check('startup');
    expect(nearby).not.toHaveBeenCalled();
    expect(await store().get()).toEqual(NONE);
  });

  it('mette in coda i nuovi e quelli in errore, non gli annullati a mano', async () => {
    await saveSettings(db(), user, { activePresetId: 'p', place: RIMINI });
    await savePresets(db(), user, [preset('p', ['lidl'])]);
    await auto.check('startup');
    expect(enqueue).toHaveBeenLastCalledWith(await Promise.all([1, 2, 3, 4].map((n) => idOf(n))));

    await set(2, { status: 'error', error: 'rete' });
    await set(3, { cancelledAt: now });
    await set(4, { status: 'downloaded' });
    now = new Date('2026-12-20T23:03:00Z'); // la mezzanotte dopo
    await auto.check('tick');
    expect(enqueue).toHaveBeenLastCalledWith([await idOf(1), await idOf(2)]);
    expect(await store().get()).toEqual({
      ranAt: now.toISOString(),
      succeededAt: now.toISOString(),
      queued: 2,
      errors: [],
    });
  });

  it('un errore si registra e non si ripete fino alla notte dopo', async () => {
    await saveSettings(db(), user, { activePresetId: 'p', place: RIMINI });
    await savePresets(db(), user, [preset('p', ['lidl'])]);
    nearby.mockRejectedValue(new Error('dc giù'));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await auto.check('startup');
    const after = await store().get();
    expect(after.errors).not.toEqual([]);
    expect(after.succeededAt).toBeNull();
    expect(nearby).toHaveBeenCalledTimes(1);

    now = new Date('2026-12-20T10:05:00Z');
    await auto.check('tick');
    expect(nearby).toHaveBeenCalledTimes(1);
    // Riavviando l'API si riprova: l'ultima riuscita è di prima della mezzanotte.
    await auto.check('startup');
    expect(nearby).toHaveBeenCalledTimes(2);
  });

  it('retailersAdded cerca solo le insegne nuove e non registra', async () => {
    await saveSettings(db(), user, { activePresetId: 'p', place: RIMINI });
    await savePresets(db(), user, [preset('p', ['lidl', 'coop'])]);
    const stop = auto.start();
    const startedAt = now.toISOString();
    now = new Date('2026-12-20T11:00:00Z');
    await auto.retailersAdded(['coop']);
    stop();
    expect(enqueue).toHaveBeenLastCalledWith([await idOf(7)]);
    expect((await store().get()).ranAt).toBe(startedAt);
  });

  it('prima di start retailersAdded non fa niente', async () => {
    await saveSettings(db(), user, { activePresetId: 'p', place: RIMINI });
    await savePresets(db(), user, [preset('p', ['lidl'])]);
    await auto.retailersAdded(['lidl']);
    expect(nearby).not.toHaveBeenCalled();
  });
});
