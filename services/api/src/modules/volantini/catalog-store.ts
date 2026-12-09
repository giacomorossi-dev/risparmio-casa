// L'elenco nazionale delle insegne, nel DB (volantini_retailers + riga singola
// volantini_catalog_state). Costruirlo è lento di proposito (vedi buildCatalog):
// lo stato parziale si salva a ogni checkpoint, così riprende dopo un riavvio;
// l'elenco si sostituisce in una transazione solo a costruzione finita, quindi
// il precedente non si perde mai.
import { type Database, schema } from '@rc/db';
import type { BuildProgress, CatalogStatus, Retailer } from '@rc/dc/model';
import {
  acceptList,
  type BuildState,
  buildCatalog,
  type CatalogEntry,
  isResumable,
  isStale,
  RejectedList,
  toRetailers,
} from '@rc/dc/server';
import { eq } from 'drizzle-orm';

const { volantiniRetailers, volantiniCatalogState } = schema;

const STATE_ID = 1;
const RECHECK_EVERY = 6 * 60 * 60 * 1000;
/** Righe per INSERT: sotto il limite di parametri di Postgres. */
const INSERT_CHUNK = 1000;

export interface CatalogStore {
  getCatalog(): Promise<Retailer[]>;
  /** updatedAt e count dal DB; building/progress in memoria; error = ultimo errore (anche salvato). */
  getStatus(): Promise<CatalogStatus>;
  /** Avvia una costruzione in background se non ce n'è una in corso. */
  update(): Promise<CatalogStatus>;
  /** Se l'elenco è vecchio lo aggiorna, poi ricontrolla ogni 6 ore. Ritorna lo stop dei timer. */
  startAutoUpdate(): () => void;
  /** Carica un elenco da file; 'older' se quello nel DB è più recente. */
  importList(entries: CatalogEntry[], updatedAt: string): Promise<'imported' | 'older'>;
}

/** L'elenco nel DB; `build` lo legge da dc (i test passano un finto). */
export function createCatalogStore(
  db: Database,
  build: typeof buildCatalog = buildCatalog,
  now: () => number = Date.now,
): CatalogStore {
  let building = false;
  let progress: BuildProgress | null = null;
  /** undefined: nessun errore in questa vita del processo, vale quello salvato. */
  let error: string | null | undefined;

  const readState = async () => {
    const [row] = await db
      .select()
      .from(volantiniCatalogState)
      .where(eq(volantiniCatalogState.id, STATE_ID));
    return row;
  };

  const readEntries = async (): Promise<CatalogEntry[]> => db.select().from(volantiniRetailers);

  const upsertState = (values: Partial<typeof volantiniCatalogState.$inferInsert>) =>
    db
      .insert(volantiniCatalogState)
      .values({ id: STATE_ID, ...values })
      .onConflictDoUpdate({ target: volantiniCatalogState.id, set: values });

  /** Cancella e reinserisce le righe in una transazione: se fallisce, resta il vecchio elenco. */
  async function save(entries: CatalogEntry[], updatedAt: Date) {
    await db.transaction(async (tx) => {
      await tx.delete(volantiniRetailers);
      for (let i = 0; i < entries.length; i += INSERT_CHUNK) {
        await tx.insert(volantiniRetailers).values(entries.slice(i, i + INSERT_CHUNK));
      }
      await tx
        .insert(volantiniCatalogState)
        .values({ id: STATE_ID, updatedAt, partial: null, lastError: null })
        .onConflictDoUpdate({
          target: volantiniCatalogState.id,
          set: { updatedAt, partial: null, lastError: null },
        });
    });
  }

  const getCatalog = async () => toRetailers(await readEntries());

  async function getStatus(): Promise<CatalogStatus> {
    const [state, retailers] = await Promise.all([readState(), getCatalog()]);
    return {
      updatedAt: state?.updatedAt?.toISOString() ?? null,
      count: retailers.length,
      building,
      progress,
      error: error === undefined ? (state?.lastError ?? null) : error,
    };
  }

  async function loadPartial(): Promise<BuildState | null> {
    const partial = (await readState())?.partial as BuildState | null | undefined;
    return partial && isResumable(partial, now()) ? partial : null;
  }

  async function run() {
    try {
      const resume = await loadPartial();
      const entries = await build({
        resume,
        onProgress: (p) => {
          progress = p;
        },
        onCheckpoint: async (state) => {
          await upsertState({ partial: state as unknown as Record<string, unknown> });
        },
      });
      const accepted = acceptList(entries, (await getCatalog()).length);
      await save(accepted, new Date(now()));
    } catch (err) {
      console.error('costruzione elenco insegne fallita:', err);
      const message = err instanceof Error ? err.message : String(err);
      error = message;
      try {
        await upsertState(
          err instanceof RejectedList
            ? { lastError: message, partial: null }
            : { lastError: message },
        );
      } catch (saveErr) {
        console.error('errore non salvato nel DB:', saveErr);
      }
    } finally {
      building = false;
      progress = null;
    }
  }

  async function update(): Promise<CatalogStatus> {
    if (!building) {
      // Il flag si alza prima di qualsiasi await: due update() di fila partono una volta sola.
      building = true;
      progress = null;
      error = null;
      void run();
    }
    return getStatus();
  }

  const refreshIfStale = async () => {
    if (building) return;
    const state = await readState();
    if (isStale(state?.updatedAt?.toISOString() ?? null, now())) await update();
  };

  function startAutoUpdate(): () => void {
    const check = () =>
      refreshIfStale().catch((err) => console.error('controllo elenco insegne fallito:', err));
    void check();
    const timer = setInterval(check, RECHECK_EVERY);
    timer.unref();
    return () => clearInterval(timer);
  }

  async function importList(entries: CatalogEntry[], updatedAt: string) {
    const current = (await readState())?.updatedAt;
    if (current && current.getTime() > Date.parse(updatedAt)) return 'older';
    await save(entries, new Date(updatedAt));
    return 'imported';
  }

  return { getCatalog, getStatus, update, startAutoUpdate, importList };
}
