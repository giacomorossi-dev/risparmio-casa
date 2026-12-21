// Lo stato della ricerca automatica dei volantini nuovi: una riga sola di
// volantini_auto_scan con l'ultima esecuzione, l'ultima riuscita, quanti
// volantini ha messo in coda e gli errori.
import { type Database, schema } from '@rc/db';

const { volantiniAutoScan } = schema;

export interface AutoScanStatus {
  ranAt: string | null;
  succeededAt: string | null;
  queued: number;
  errors: string[];
  /** Le esecuzioni del giorno di ranAt (giorno di Roma), questa compresa. */
  attempts: number;
}

export interface AutoScanStore {
  get(): Promise<AutoScanStatus>;
  /** Un'esecuzione non riuscita lascia l'ultima riuscita com'era. */
  record(run: {
    ranAt: Date;
    succeeded: boolean;
    queued: number;
    errors: string[];
    attempts: number;
  }): Promise<void>;
}

export function createAutoScanStore(db: Database): AutoScanStore {
  return {
    async get() {
      const [row] = await db.select().from(volantiniAutoScan);
      return {
        ranAt: row?.ranAt?.toISOString() ?? null,
        succeededAt: row?.succeededAt?.toISOString() ?? null,
        queued: row?.queued ?? 0,
        errors: row?.errors ?? [],
        attempts: row?.attempts ?? 0,
      };
    },

    async record({ ranAt, succeeded, queued, errors, attempts }) {
      const values = { ranAt, queued, errors, attempts, ...(succeeded && { succeededAt: ranAt }) };
      await db
        .insert(volantiniAutoScan)
        .values({ id: 1, ...values })
        .onConflictDoUpdate({ target: volantiniAutoScan.id, set: values });
    },
  };
}
