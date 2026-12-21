import { type Database, schema } from '@rc/db';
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
const NONE = { ranAt: null, succeededAt: null, queued: 0, errors: [], attempts: 0 };

describe('dueToRun', () => {
  const now = new Date('2026-12-20T10:00:00Z'); // ultima mezzanotte: 2026-12-19T23:00Z
  const yesterday = '2026-12-19T22:30:00.000Z';
  const tonight = '2026-12-19T23:03:00.000Z';
  const anHourAgo = '2026-12-20T09:00:00.000Z';
  const justNow = '2026-12-20T09:30:00.000Z';
  const failed = (ranAt: string, attempts: number) => ({
    ...NONE,
    ranAt,
    succeededAt: yesterday,
    attempts,
  });

  it('mai girata: sì', () => {
    expect(dueToRun(NONE, now)).toBe(true);
  });
  it("girata prima dell'ultima mezzanotte, riuscita o no: sì", () => {
    expect(dueToRun({ ...NONE, ranAt: yesterday, succeededAt: yesterday, attempts: 1 }, now)).toBe(
      true,
    );
    expect(dueToRun(failed(yesterday, 4), now)).toBe(true);
  });
  it('riuscita dopo mezzanotte: no', () => {
    expect(dueToRun({ ...NONE, ranAt: tonight, succeededAt: tonight, attempts: 1 }, now)).toBe(
      false,
    );
  });
  it("non riuscita: si riprova dopo un'ora", () => {
    expect(dueToRun(failed(justNow, 1), now)).toBe(false);
    expect(dueToRun(failed(anHourAgo, 1), now)).toBe(true);
  });
  it('non riuscita: al più 4 esecuzioni al giorno', () => {
    expect(dueToRun(failed(anHourAgo, 3), now)).toBe(true);
    expect(dueToRun(failed(anHourAgo, 4), now)).toBe(false);
  });
});

describe('controllo della ricerca automatica', () => {
  it('un errore prima di cominciare (DB giù) finisce nel log, non sparisce', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const down = new Error('DB giù');
    const auto = createAutoScan({
      db: undefined as unknown as Database,
      userId: async () => 'u',
      catalog: { getCatalog: async () => [] },
      flyers: { saveScan: async () => '', toQueue: async () => [] },
      queue: { enqueue: async () => {} },
      nearbyFlyers: async () => [],
      store: {
        get: () => Promise.reject(down),
        record: async () => {},
      },
      now: () => new Date('2026-12-20T10:00:00Z'),
    });
    await expect(auto.check()).resolves.toBeUndefined();
    expect(logged).toHaveBeenCalledWith(expect.stringContaining('ricerca automatica'), down);
    logged.mockRestore();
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
    await auto.check();
    expect(nearby).not.toHaveBeenCalled();
    expect(await store().get()).toEqual(NONE);
  });

  it('mette in coda i nuovi e quelli in errore, non gli annullati a mano', async () => {
    await saveSettings(db(), user, { activePresetId: 'p', place: RIMINI });
    await savePresets(db(), user, [preset('p', ['lidl'])]);
    await auto.check();
    expect(enqueue).toHaveBeenLastCalledWith(await Promise.all([1, 2, 3, 4].map((n) => idOf(n))));

    await set(2, { status: 'error', error: 'rete' });
    await set(3, { cancelledAt: now });
    await set(4, { status: 'downloaded' });
    now = new Date('2026-12-20T23:03:00Z'); // la mezzanotte dopo
    await auto.check();
    expect(enqueue).toHaveBeenLastCalledWith([await idOf(1), await idOf(2)]);
    expect(await store().get()).toEqual({
      ranAt: now.toISOString(),
      succeededAt: now.toISOString(),
      queued: 2,
      errors: [],
      // La prima del giorno: quella di prima era del 20, prima della mezzanotte.
      attempts: 1,
    });
  });

  it("un errore si riprova dopo un'ora, al più 4 volte al giorno, e di nuovo la notte dopo", async () => {
    await saveSettings(db(), user, { activePresetId: 'p', place: RIMINI });
    await savePresets(db(), user, [preset('p', ['lidl'])]);
    nearby.mockRejectedValue(new Error('dc giù'));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const at = async (iso: string) => {
      now = new Date(iso);
      await auto.check();
      return nearby.mock.calls.length;
    };
    expect(await at('2026-12-20T10:00:00Z')).toBe(1);
    const after = await store().get();
    expect(after.errors).not.toEqual([]);
    expect(after.succeededAt).toBeNull();
    expect(after.attempts).toBe(1);
    // Né i controlli né un riavvio la ripetono prima di un'ora.
    expect(await at('2026-12-20T10:05:00Z')).toBe(1);
    expect(await at('2026-12-20T10:59:00Z')).toBe(1);
    expect(await at('2026-12-20T11:00:00Z')).toBe(2);
    expect(await at('2026-12-20T12:00:00Z')).toBe(3);
    expect(await at('2026-12-20T13:00:00Z')).toBe(4);
    expect(await at('2026-12-20T14:00:00Z')).toBe(4);
    expect(await at('2026-12-20T23:01:00Z')).toBe(5);
    expect((await store().get()).attempts).toBe(1);
  });

  it("un'insegna tolta dai preset durante la ricerca non entra in coda", async () => {
    await saveSettings(db(), user, { activePresetId: 'p', place: RIMINI });
    await savePresets(db(), user, [preset('p', ['lidl'])]);
    nearby.mockImplementation(async () => {
      // Mentre dc risponde, l'utente toglie Lidl dal preset.
      await savePresets(db(), user, [preset('p', ['coop'])]);
      return cards;
    });
    await auto.check();
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('retailersAdded cerca solo le insegne nuove e non registra', async () => {
    await saveSettings(db(), user, { activePresetId: 'p', place: RIMINI });
    await savePresets(db(), user, [preset('p', ['lidl', 'coop'])]);
    const stop = auto.start();
    const startedAt = now.toISOString();
    now = new Date('2026-12-20T11:00:00Z');
    expect((await auto.status()).added).toBeNull();
    await auto.retailersAdded(['coop']);
    // Non è la ricerca della notte, ma la scheda Volantini la mostra.
    expect((await auto.status()).added).toEqual({
      ranAt: '2026-12-20T11:00:00.000Z',
      queued: 1,
      errors: [],
    });
    stop();
    expect(enqueue).toHaveBeenLastCalledWith([await idOf(7)]);
    expect((await store().get()).ranAt).toBe(startedAt);
  });

  it('searching è vero mentre una ricerca è in corso o aspetta il suo turno', async () => {
    await saveSettings(db(), user, { activePresetId: 'p', place: RIMINI });
    await savePresets(db(), user, [preset('p', ['lidl', 'coop'])]);
    let release = () => {};
    nearby.mockImplementation(
      () =>
        new Promise((resolve) => {
          release = () => resolve(cards);
        }),
    );
    expect(auto.searching()).toBe(false);
    const stop = auto.start();
    await vi.waitFor(() => expect(nearby).toHaveBeenCalled());
    expect(auto.searching()).toBe(true);
    // Un'insegna aggiunta ora aspetta che finisca la ricerca della notte: conta già.
    const added = auto.retailersAdded(['coop']);
    release();
    await vi.waitFor(() => expect(nearby.mock.calls.length).toBeGreaterThan(1));
    expect(auto.searching()).toBe(true);
    release();
    await added;
    stop();
    expect(auto.searching()).toBe(false);
  });

  it('prima di start retailersAdded non fa niente', async () => {
    await saveSettings(db(), user, { activePresetId: 'p', place: RIMINI });
    await savePresets(db(), user, [preset('p', ['lidl'])]);
    await auto.retailersAdded(['lidl']);
    expect(nearby).not.toHaveBeenCalled();
  });
});
