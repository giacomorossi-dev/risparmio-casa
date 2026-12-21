// La ricerca automatica dei volantini nuovi: per la località salvata e le
// insegne di tutti i preset cerca i volantini su dc e mette in coda quelli da
// leggere. Parte dopo ogni mezzanotte di Roma (controllo ogni 5 minuti) e
// all'avvio se l'ultima riuscita è di prima dell'ultima mezzanotte; aggiungendo
// insegne a un preset cerca subito solo quelle. Inerte finché `start()` non la
// accende: lo fa solo startVolantiniJobs, da dev.ts.
import type { Database } from '@rc/db';
import { type Flyer, type Place, placeKey, type Retailer } from '@rc/dc/model';
import { findFlyers, type NearbyFlyers } from '@rc/dc/server';

import type { AutoScanStatus, AutoScanStore } from './auto-scan-store.ts';
import type { CatalogStore } from './catalog-store.ts';
import type { DownloadQueue } from './download-queue.ts';
import type { FlyerStore } from './flyer-store.ts';
import { lastRomeMidnight } from './rome-time.ts';
import { loadState } from './user-data.ts';

export const AUTO_SCAN_CHECK = 5 * 60 * 1000;

/**
 * All'avvio si riparte se l'ultima esecuzione *riuscita* è di prima dell'ultima
 * mezzanotte; ai controlli periodici se l'ultima esecuzione, riuscita o no, lo è:
 * un errore non si ripete ogni 5 minuti, si riprova la notte dopo o al riavvio.
 */
export function dueToRun(status: AutoScanStatus, kind: 'startup' | 'tick', now: Date): boolean {
  const last = kind === 'startup' ? status.succeededAt : status.ranAt;
  return last === null || new Date(last) < lastRomeMidnight(now);
}

export interface ScanDeps {
  flyers: Pick<FlyerStore, 'saveScan' | 'toQueue'>;
  queue: Pick<DownloadQueue, 'enqueue'>;
  nearbyFlyers: NearbyFlyers;
}

/** Cerca su dc i volantini delle insegne, li salva e mette in coda quelli da leggere. */
export async function scanAndQueue(
  deps: ScanDeps,
  place: Place,
  retailers: Flyer[],
): Promise<{ scannedAt: string; queued: string[]; errors: string[] }> {
  const key = placeKey(place);
  const found = await findFlyers(place, retailers, deps.nearbyFlyers);
  const scannedAt = await deps.flyers.saveScan({ placeKey: key, retailers, found });
  const queued = await deps.flyers.toQueue(key, retailers);
  if (queued.length > 0) await deps.queue.enqueue(queued);
  return { scannedAt, queued, errors: found.errors };
}

export interface AutoScan {
  /** Accende la ricerca automatica: controllo subito e poi ogni 5 minuti. Ritorna lo stop. */
  start(): () => void;
  /** Un controllo: se è il momento, un'esecuzione completa. */
  check(kind: 'startup' | 'tick'): Promise<void>;
  /** Insegne appena aggiunte a un preset: le cerca subito, senza registrare. Spenta, non fa niente. */
  retailersAdded(slugs: string[]): Promise<void>;
  status(): Promise<AutoScanStatus & { enabled: boolean }>;
}

export interface AutoScanDeps extends ScanDeps {
  db: Database;
  userId: () => Promise<string>;
  catalog: Pick<CatalogStore, 'getCatalog'>;
  store: AutoScanStore;
  now: () => Date;
}

/** Un'insegna del catalogo come la vuole la ricerca su dc (come toSelection nel web). */
const toSelection = ({ name, slug, imageUrl, category }: Retailer): Flyer => ({
  name,
  slug,
  imageUrl,
  category,
});

export function createAutoScan(deps: AutoScanDeps): AutoScan {
  let started = false;
  // Un'esecuzione alla volta: le altre aspettano il loro turno.
  let chain: Promise<void> = Promise.resolve();
  const serial = (job: () => Promise<void>): Promise<void> => {
    const next = chain.then(job);
    chain = next.catch(() => {});
    return next;
  };

  /** Località salvata e insegne note al catalogo (di tutti i preset, o solo `only`); null se non c'è niente da fare. */
  async function target(only?: string[]): Promise<{ place: Place; retailers: Flyer[] } | null> {
    const state = await loadState(deps.db, await deps.userId());
    if (!state.place) return null;
    const inPresets = new Set(state.presets.flatMap((p) => p.retailers));
    const slugs = only ? only.filter((s) => inPresets.has(s)) : [...inPresets];
    if (slugs.length === 0) return null;
    const bySlug = new Map((await deps.catalog.getCatalog()).map((r) => [r.slug, r]));
    const retailers = slugs.flatMap((s) => {
      const r = bySlug.get(s);
      return r ? [toSelection(r)] : [];
    });
    return retailers.length > 0 ? { place: state.place, retailers } : null;
  }

  async function fullRun(ranAt: Date): Promise<void> {
    try {
      const t = await target();
      if (!t) return;
      const { queued, errors } = await scanAndQueue(deps, t.place, t.retailers);
      await deps.store.record({
        ranAt,
        succeeded: errors.length === 0,
        queued: queued.length,
        errors,
      });
    } catch (err) {
      console.error('Volantini: ricerca automatica non riuscita', err);
      await deps.store
        .record({ ranAt, succeeded: false, queued: 0, errors: [String(err)] })
        .catch(() => {});
    }
  }

  const check = (kind: 'startup' | 'tick') => {
    // L'ora del controllo, non di quando arriva il suo turno.
    const at = deps.now();
    return serial(async () => {
      if (dueToRun(await deps.store.get(), kind, at)) await fullRun(at);
    });
  };

  return {
    start() {
      started = true;
      void check('startup');
      const timer = setInterval(() => void check('tick'), AUTO_SCAN_CHECK);
      timer.unref();
      return () => {
        started = false;
        clearInterval(timer);
      };
    },

    check,

    retailersAdded(slugs) {
      if (!started || slugs.length === 0) return Promise.resolve();
      return serial(async () => {
        try {
          const t = await target(slugs);
          if (!t) return;
          const { errors } = await scanAndQueue(deps, t.place, t.retailers);
          if (errors.length > 0)
            console.warn('Volantini: insegne nuove cercate con errori', errors);
        } catch (err) {
          console.error('Volantini: ricerca delle insegne nuove non riuscita', err);
        }
      });
    },

    async status() {
      return { ...(await deps.store.get()), enabled: started };
    },
  };
}
