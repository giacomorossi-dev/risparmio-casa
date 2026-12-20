import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { JOBS_INTERVAL, startVolantiniJobs } from './jobs.ts';

const setup = () => {
  const stopCatalog = vi.fn();
  const catalog = { startAutoUpdate: vi.fn(() => stopCatalog) };
  const flyers = { deleteExpired: vi.fn(async () => 0) };
  const queue = { start: vi.fn() };
  const stopAuto = vi.fn();
  const autoScan = { start: vi.fn(() => stopAuto) };
  return { catalog, flyers, queue, autoScan, stopCatalog, stopAuto };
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
    const { catalog, flyers, queue, autoScan } = setup();
    const stop = startVolantiniJobs({
      env: { VOLANTINI_JOBS: 'off' },
      catalog,
      flyers,
      queue,
      autoScan,
    });
    expect(stop).toBeNull();
    expect(autoScan.start).not.toHaveBeenCalled();
    expect(catalog.startAutoUpdate).not.toHaveBeenCalled();
    expect(flyers.deleteExpired).not.toHaveBeenCalled();
    expect(queue.start).not.toHaveBeenCalled();
  });

  it("altrimenti aggiorna l'elenco, pulisce subito e ogni 6 ore e fa ripartire la coda una volta", async () => {
    const { catalog, flyers, queue, autoScan, stopCatalog } = setup();
    const stop = startVolantiniJobs({ env: {}, catalog, flyers, queue, autoScan });
    expect(stop).toBeTypeOf('function');
    expect(catalog.startAutoUpdate).toHaveBeenCalledTimes(1);
    expect(flyers.deleteExpired).toHaveBeenCalledTimes(1);
    expect(queue.start).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(JOBS_INTERVAL);
    expect(flyers.deleteExpired).toHaveBeenCalledTimes(2);

    stop?.();
    expect(stopCatalog).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(JOBS_INTERVAL * 2);
    expect(flyers.deleteExpired).toHaveBeenCalledTimes(2);
    expect(queue.start).toHaveBeenCalledTimes(1);
  });

  it('avvia la ricerca automatica e la ferma con stop', () => {
    const { catalog, flyers, queue, autoScan, stopAuto } = setup();
    const stop = startVolantiniJobs({ env: {}, catalog, flyers, queue, autoScan });
    expect(autoScan.start).toHaveBeenCalledTimes(1);
    stop?.();
    expect(stopAuto).toHaveBeenCalledTimes(1);
  });

  it('una pulizia che fallisce viene registrata, non diventa un errore non gestito', async () => {
    const { catalog, queue, autoScan } = setup();
    const flyers = { deleteExpired: vi.fn(async () => Promise.reject(new Error('db giù'))) };
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const stop = startVolantiniJobs({ env: {}, catalog, flyers, queue, autoScan });
    await vi.advanceTimersByTimeAsync(0);
    expect(error).toHaveBeenCalledTimes(1);
    stop?.();
  });
});
