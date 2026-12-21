// La ricerca automatica dei volantini nuovi: per la località salvata e le
// insegne di tutti i preset cerca i volantini su dc e mette in coda quelli da
// leggere. Parte dopo ogni mezzanotte di Roma (controllo subito all'avvio e poi
// ogni 5 minuti); dopo un errore riprova ogni ora, al più 4 volte al giorno; aggiungendo
// insegne a un preset cerca subito solo quelle. Inerte finché `start()` non la
// accende: lo fa solo startVolantiniJobs, da dev.ts.
import type { Database } from '@rc/db';
import { type Flyer, type Place, placeKey, toSelection } from '@rc/dc/model';
import { findFlyers, type NearbyFlyers } from '@rc/dc/server';

import type { AutoScanStatus, AutoScanStore } from './auto-scan-store.ts';
import type { CatalogStore } from './catalog-store.ts';
import type { DownloadQueue } from './download-queue.ts';
import type { FlyerStore } from './flyer-store.ts';
import { lastRomeMidnight } from './rome-time.ts';
import { loadState } from './user-data.ts';

export const AUTO_SCAN_CHECK = 5 * 60 * 1000;
/** Dopo un'esecuzione non riuscita si riprova non prima di un'ora… */
export const AUTO_SCAN_RETRY = 60 * 60 * 1000;
/** …e al più fino a 4 esecuzioni nello stesso giorno. */
export const AUTO_SCAN_MAX_RUNS = 4;

/**
 * Si parte se l'ultima esecuzione è di prima dell'ultima mezzanotte di Roma (o
 * non c'è). Se non è riuscita (errori, anche solo una categoria non letta) si
 * riprova dopo un'ora, al più 4 esecuzioni al giorno: all'avvio come ai
 * controlli, così né i riavvii né i controlli ogni 5 minuti la ripetono subito.
 */
export function dueToRun(status: AutoScanStatus, now: Date): boolean {
  if (status.ranAt === null) return true;
  const ranAt = new Date(status.ranAt);
  if (ranAt < lastRomeMidnight(now)) return true;
  const failed = status.succeededAt !== status.ranAt;
  return (
    failed &&
    status.attempts < AUTO_SCAN_MAX_RUNS &&
    now.getTime() - ranAt.getTime() >= AUTO_SCAN_RETRY
  );
}

export interface ScanDeps {
  flyers: Pick<FlyerStore, 'saveScan' | 'toQueue'>;
  queue: Pick<DownloadQueue, 'enqueue'>;
  nearbyFlyers: NearbyFlyers;
}

/**
 * Cerca su dc i volantini delle insegne, li salva e mette in coda quelli da
 * leggere, solo delle insegne che i preset dell'utente usano ancora.
 */
export async function scanAndQueue(
  deps: ScanDeps,
  place: Place,
  retailers: Flyer[],
  userId: string,
): Promise<{ scannedAt: string; queued: string[]; errors: string[] }> {
  const key = placeKey(place);
  const found = await findFlyers(place, retailers, deps.nearbyFlyers);
  const scannedAt = await deps.flyers.saveScan({ placeKey: key, retailers, found });
  const queued = await deps.flyers.toQueue(key, retailers, userId);
  if (queued.length > 0) await deps.queue.enqueue(queued);
  return { scannedAt, queued, errors: found.errors };
}

/** L'ultima ricerca dei negozi appena aggiunti a un preset (in memoria: dopo un riavvio, null). */
export interface AddedSearch {
  ranAt: string;
  queued: number;
  errors: string[];
}

export interface AutoScan {
  /** Accende la ricerca automatica: controllo subito e poi ogni 5 minuti. Ritorna lo stop. */
  start(): () => void;
  /** Un controllo: se è il momento (dueToRun), un'esecuzione completa. */
  check(): Promise<void>;
  /** Insegne appena aggiunte a un preset: le cerca subito, senza registrare. Spenta, non fa niente. */
  retailersAdded(slugs: string[]): Promise<void>;
  /** Una ricerca è in corso o aspetta il suo turno: l'elenco dei volantini può cambiare da solo. */
  searching(): boolean;
  status(): Promise<AutoScanStatus & { enabled: boolean; added: AddedSearch | null }>;
}

export interface AutoScanDeps extends ScanDeps {
  db: Database;
  userId: () => Promise<string>;
  catalog: Pick<CatalogStore, 'getCatalog'>;
  store: AutoScanStore;
  now: () => Date;
}

export function createAutoScan(deps: AutoScanDeps): AutoScan {
  let started = false;
  let added: AddedSearch | null = null;
  /** Le ricerche in corso o in attesa del loro turno. */
  let pending = 0;
  // Un'esecuzione alla volta: le altre aspettano il loro turno.
  let chain: Promise<void> = Promise.resolve();
  const serial = (job: () => Promise<void>): Promise<void> => {
    const next = chain.then(job);
    chain = next.catch(() => {});
    return next;
  };

  /** Località salvata e insegne note al catalogo (di tutti i preset, o solo `only`); null se non c'è niente da fare. */
  async function target(
    only?: string[],
  ): Promise<{ userId: string; place: Place; retailers: Flyer[] } | null> {
    const userId = await deps.userId();
    const state = await loadState(deps.db, userId);
    if (!state.place) return null;
    const inPresets = new Set(state.presets.flatMap((p) => p.retailers));
    const slugs = only ? only.filter((s) => inPresets.has(s)) : [...inPresets];
    if (slugs.length === 0) return null;
    const bySlug = new Map((await deps.catalog.getCatalog()).map((r) => [r.slug, r]));
    const retailers = slugs.flatMap((s) => {
      const r = bySlug.get(s);
      return r ? [toSelection(r)] : [];
    });
    return retailers.length > 0 ? { userId, place: state.place, retailers } : null;
  }

  async function fullRun(ranAt: Date, before: AutoScanStatus): Promise<void> {
    // Le esecuzioni del giorno: si ricomincia a contare dopo mezzanotte.
    const sameDay = before.ranAt !== null && new Date(before.ranAt) >= lastRomeMidnight(ranAt);
    const attempts = sameDay ? before.attempts + 1 : 1;
    pending += 1;
    try {
      const t = await target();
      if (!t) return;
      const { queued, errors } = await scanAndQueue(deps, t.place, t.retailers, t.userId);
      await deps.store.record({
        ranAt,
        succeeded: errors.length === 0,
        queued: queued.length,
        errors,
        attempts,
      });
    } catch (err) {
      console.error('Volantini: ricerca automatica non riuscita', err);
      await deps.store
        .record({ ranAt, succeeded: false, queued: 0, errors: [String(err)], attempts })
        .catch(() => {});
    } finally {
      pending -= 1;
    }
  }

  const check = () => {
    // L'ora del controllo, non di quando arriva il suo turno.
    const at = deps.now();
    return serial(async () => {
      // Nessun errore esce da qui: il timer non aspetta il controllo, e una
      // promessa rifiutata senza nessuno che la gestisca fermerebbe l'API.
      try {
        const before = await deps.store.get();
        if (dueToRun(before, at)) await fullRun(at, before);
      } catch (err) {
        console.error('Volantini: controllo della ricerca automatica non riuscito', err);
      }
    });
  };

  return {
    start() {
      started = true;
      void check();
      const timer = setInterval(() => void check(), AUTO_SCAN_CHECK);
      timer.unref();
      return () => {
        started = false;
        clearInterval(timer);
      };
    },

    check,

    retailersAdded(slugs) {
      if (!started || slugs.length === 0) return Promise.resolve();
      // Conta da subito: chi legge l'elenco ora sa che sta per cambiare.
      pending += 1;
      return serial(async () => {
        const ranAt = deps.now().toISOString();
        try {
          const t = await target(slugs);
          if (!t) return;
          const { queued, errors } = await scanAndQueue(deps, t.place, t.retailers, t.userId);
          added = { ranAt, queued: queued.length, errors };
          if (errors.length > 0)
            console.warn('Volantini: insegne nuove cercate con errori', errors);
        } catch (err) {
          added = { ranAt, queued: 0, errors: [String(err)] };
          console.error('Volantini: ricerca delle insegne nuove non riuscita', err);
        } finally {
          pending -= 1;
        }
      });
    },

    searching: () => pending > 0,

    async status() {
      return { ...(await deps.store.get()), enabled: started, added };
    },
  };
}
