import type { AutoScan } from './auto-scan.ts';
import type { CatalogStore } from './catalog-store.ts';
import type { DownloadQueue } from './download-queue.ts';
import type { FlyerStore } from './flyer-store.ts';

export const JOBS_INTERVAL = 6 * 60 * 60 * 1000;

/**
 * Aggiornamento elenco, pulizia dei volantini scaduti (subito e ogni 6 ore),
 * ripartenza della coda e ricerca automatica dei volantini nuovi. null se VOLANTINI_JOBS=off.
 */
export function startVolantiniJobs(opts: {
  env: Record<string, string | undefined>;
  catalog: Pick<CatalogStore, 'startAutoUpdate'>;
  flyers: Pick<FlyerStore, 'deleteExpired'>;
  queue: Pick<DownloadQueue, 'start'>;
  autoScan: Pick<AutoScan, 'start'>;
}): (() => void) | null {
  if (opts.env.VOLANTINI_JOBS === 'off') return null;

  const stopCatalog = opts.catalog.startAutoUpdate();
  const cleanup = () => {
    opts.flyers.deleteExpired().catch((err: unknown) => {
      console.error('Volantini: pulizia dei volantini scaduti fallita', err);
    });
  };
  cleanup();
  const timer = setInterval(cleanup, JOBS_INTERVAL);
  timer.unref();
  opts.queue.start();
  const stopAutoScan = opts.autoScan.start();

  return () => {
    stopCatalog();
    clearInterval(timer);
    stopAutoScan();
  };
}
