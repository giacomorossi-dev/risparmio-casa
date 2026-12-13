import type { CatalogStore } from './catalog-store.ts';
import type { FlyerStore } from './flyer-store.ts';

export const JOBS_INTERVAL = 6 * 60 * 60 * 1000;

/** Aggiornamento elenco + pulizia volantini, subito e ogni 6 ore. null se VOLANTINI_JOBS=off. */
export function startVolantiniJobs(opts: {
  env: Record<string, string | undefined>;
  catalog: Pick<CatalogStore, 'startAutoUpdate'>;
  flyers: Pick<FlyerStore, 'deleteExpired'>;
}): (() => void) | null {
  if (opts.env.VOLANTINI_JOBS === 'off') return null;

  const stopCatalog = opts.catalog.startAutoUpdate();
  const cleanup = () => {
    opts.flyers.deleteExpired().catch((err: unknown) => {
      console.error('Volantini: pulizia dei volantini non usati fallita', err);
    });
  };
  cleanup();
  const timer = setInterval(cleanup, JOBS_INTERVAL);
  timer.unref();

  return () => {
    stopCatalog();
    clearInterval(timer);
  };
}
