import { beforeEach, expect, it } from 'vitest';

import { describeWithTestDb, resetCommonTables, testDb } from '../../test/db.ts';
import { type AutoScanStore, createAutoScanStore } from './auto-scan-store.ts';

describeWithTestDb('volantini: stato della ricerca automatica', () => {
  let store: AutoScanStore;

  beforeEach(async () => {
    await resetCommonTables(testDb());
    store = createAutoScanStore(testDb());
  });

  it('senza esecuzioni: tutto null e niente errori', async () => {
    expect(await store.get()).toEqual({
      ranAt: null,
      succeededAt: null,
      queued: 0,
      errors: [],
      attempts: 0,
    });
  });

  it("un'esecuzione non riuscita tiene l'ultima riuscita", async () => {
    const first = new Date('2026-12-19T23:03:00Z');
    const second = new Date('2026-12-20T23:03:00Z');
    await store.record({ ranAt: first, succeeded: true, queued: 2, errors: [], attempts: 1 });
    await store.record({
      ranAt: second,
      succeeded: false,
      queued: 0,
      errors: ['dc giù'],
      attempts: 1,
    });
    expect(await store.get()).toEqual({
      ranAt: second.toISOString(),
      succeededAt: first.toISOString(),
      queued: 0,
      errors: ['dc giù'],
      attempts: 1,
    });
  });
});
