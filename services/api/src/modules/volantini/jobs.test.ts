import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { JOBS_INTERVAL, startVolantiniJobs } from './jobs.ts';

const setup = () => {
  const stopCatalog = vi.fn();
  const catalog = { startAutoUpdate: vi.fn(() => stopCatalog) };
  const flyers = { deleteExpired: vi.fn(async () => 0) };
  return { catalog, flyers, stopCatalog };
};

describe('startVolantiniJobs', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('con VOLANTINI_JOBS=off non parte niente', () => {
    const { catalog, flyers } = setup();
    const stop = startVolantiniJobs({ env: { VOLANTINI_JOBS: 'off' }, catalog, flyers });
    expect(stop).toBeNull();
    expect(catalog.startAutoUpdate).not.toHaveBeenCalled();
    expect(flyers.deleteExpired).not.toHaveBeenCalled();
  });

  it("altrimenti aggiorna l'elenco e pulisce subito, poi ogni 6 ore, finché non si ferma", async () => {
    const { catalog, flyers, stopCatalog } = setup();
    const stop = startVolantiniJobs({ env: {}, catalog, flyers });
    expect(stop).toBeTypeOf('function');
    expect(catalog.startAutoUpdate).toHaveBeenCalledTimes(1);
    expect(flyers.deleteExpired).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(JOBS_INTERVAL);
    expect(flyers.deleteExpired).toHaveBeenCalledTimes(2);

    stop?.();
    expect(stopCatalog).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(JOBS_INTERVAL * 2);
    expect(flyers.deleteExpired).toHaveBeenCalledTimes(2);
  });

  it('una pulizia che fallisce viene registrata, non diventa un errore non gestito', async () => {
    const { catalog } = setup();
    const flyers = { deleteExpired: vi.fn(async () => Promise.reject(new Error('db giù'))) };
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const stop = startVolantiniJobs({ env: {}, catalog, flyers });
    await vi.advanceTimersByTimeAsync(0);
    expect(error).toHaveBeenCalledTimes(1);
    stop?.();
  });
});
