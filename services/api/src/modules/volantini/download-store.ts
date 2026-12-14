// La coda di scaricamento nel DB: stato e pagine lette dei volantini
// (volantini_flyers), prodotti letti (volantini_flyer_products) e livello delle
// risorse (volantini_download_settings, una riga sola).
import { type Database, schema } from '@rc/db';
import { DEFAULT_LEVEL, type DownloadLevel, romeDay } from '@rc/dc/model';
import type { FlyerMeta } from '@rc/dc/server';
import type { ReadProduct } from '@rc/reader';
import { and, asc, eq, gte, inArray, isNull, or, sql } from 'drizzle-orm';

const { volantiniFlyers, volantiniFlyerProducts, volantiniDownloadSettings } = schema;

export interface QueuedFlyer {
  id: string;
  url: string;
  publicationId: string | null;
  expiresOn: string | null;
  pagesRead: number;
}

export interface DownloadStore {
  /**
   * idle o error, non scaduti → queued (queued_at = ora, error = null). L'ordine
   * dell'elenco resta: ogni id ha queued_at = ora + la sua posizione in ms.
   */
  enqueue(ids: string[]): Promise<void>;
  /** queued o downloading → idle; le pagine lette restano. */
  cancel(id: string): Promise<void>;
  /** downloading → queued: in un processo nuovo nessun volantino è in lettura. */
  requeueInterrupted(): Promise<void>;
  /** C'è almeno un volantino in coda. */
  hasQueued(): Promise<boolean>;
  /** Il queued più vecchio (queued_at, poi id), passato a downloading in una sola istruzione SQL; null se non ce n'è. */
  next(): Promise<QueuedFlyer | null>;
  saveMeta(id: string, meta: FlyerMeta): Promise<void>;
  setPagesTotal(id: string, total: number): Promise<void>;
  /**
   * In una transazione, solo se è ancora downloading: pages_read = pagesRead e
   * prodotti della pagina sostituiti (position da 1). false se annullato o cancellato.
   */
  savePage(id: string, page: number, pagesRead: number, products: ReadProduct[]): Promise<boolean>;
  /** downloading → downloaded (downloaded_at = ora). Niente se non è più downloading. */
  finish(id: string): Promise<void>;
  /** downloading → error col messaggio. Niente se non è più downloading. */
  fail(id: string, message: string): Promise<void>;
  /** Il livello salvato; senza riga, DEFAULT_LEVEL. */
  level(): Promise<DownloadLevel>;
  setLevel(level: DownloadLevel): Promise<void>;
}

const SETTINGS_ID = 1;

/** Il volantino `id`, solo se è ancora in scaricamento. */
const stillDownloading = (id: string) =>
  and(eq(volantiniFlyers.id, id), eq(volantiniFlyers.status, 'downloading'));

export function createDownloadStore(
  db: Database,
  now: () => Date = () => new Date(),
): DownloadStore {
  return {
    async enqueue(ids) {
      if (ids.length === 0) return;
      const at = now();
      // array_position parte da 1: il primo id ha queued_at = at.
      const queuedAt = sql<Date>`${at}::timestamptz + (array_position(${sql.param(ids)}::uuid[], ${volantiniFlyers.id}) - 1) * interval '1 millisecond'`;
      await db
        .update(volantiniFlyers)
        .set({ status: 'queued', queuedAt, error: null })
        .where(
          and(
            inArray(volantiniFlyers.id, ids),
            inArray(volantiniFlyers.status, ['idle', 'error']),
            // Scaduto dal giorno dopo la scadenza (ora italiana): il giorno stesso vale ancora.
            or(isNull(volantiniFlyers.expiresOn), gte(volantiniFlyers.expiresOn, romeDay(at))),
          ),
        );
    },

    async cancel(id) {
      await db
        .update(volantiniFlyers)
        .set({ status: 'idle' })
        .where(
          and(
            eq(volantiniFlyers.id, id),
            inArray(volantiniFlyers.status, ['queued', 'downloading']),
          ),
        );
    },

    async requeueInterrupted() {
      await db
        .update(volantiniFlyers)
        .set({ status: 'queued' })
        .where(eq(volantiniFlyers.status, 'downloading'));
    },

    async hasQueued() {
      const rows = await db
        .select({ id: volantiniFlyers.id })
        .from(volantiniFlyers)
        .where(eq(volantiniFlyers.status, 'queued'))
        .limit(1);
      return rows.length > 0;
    },

    async next() {
      const oldest = db
        .select({ id: volantiniFlyers.id })
        .from(volantiniFlyers)
        .where(eq(volantiniFlyers.status, 'queued'))
        .orderBy(asc(volantiniFlyers.queuedAt), asc(volantiniFlyers.id))
        .limit(1)
        .for('update', { skipLocked: true });
      const [row] = await db
        .update(volantiniFlyers)
        .set({ status: 'downloading' })
        .where(eq(volantiniFlyers.id, sql`(${oldest})`))
        .returning({
          id: volantiniFlyers.id,
          url: volantiniFlyers.url,
          publicationId: volantiniFlyers.publicationId,
          expiresOn: volantiniFlyers.expiresOn,
          pagesRead: volantiniFlyers.pagesRead,
        });
      return row ?? null;
    },

    async saveMeta(id, meta) {
      await db
        .update(volantiniFlyers)
        .set({ publicationId: meta.publicationId, expiresOn: meta.expiresOn })
        .where(eq(volantiniFlyers.id, id));
    },

    async setPagesTotal(id, total) {
      await db.update(volantiniFlyers).set({ pagesTotal: total }).where(eq(volantiniFlyers.id, id));
    },

    savePage(id, page, pagesRead, products) {
      return db.transaction(async (tx) => {
        // L'update blocca la riga: un Annulla concorrente aspetta la fine della transazione.
        const [row] = await tx
          .update(volantiniFlyers)
          .set({ pagesRead })
          .where(stillDownloading(id))
          .returning({ id: volantiniFlyers.id });
        if (!row) return false;
        await tx
          .delete(volantiniFlyerProducts)
          .where(
            and(eq(volantiniFlyerProducts.flyerId, id), eq(volantiniFlyerProducts.page, page)),
          );
        if (products.length > 0) {
          await tx.insert(volantiniFlyerProducts).values(
            products.map((p, i) => ({
              flyerId: id,
              page,
              position: i + 1,
              name: p.name,
              price: p.price,
            })),
          );
        }
        return true;
      });
    },

    async finish(id) {
      await db
        .update(volantiniFlyers)
        .set({ status: 'downloaded', downloadedAt: now() })
        .where(stillDownloading(id));
    },

    async fail(id, message) {
      await db
        .update(volantiniFlyers)
        .set({ status: 'error', error: message })
        .where(stillDownloading(id));
    },

    async level() {
      const [row] = await db
        .select({ level: volantiniDownloadSettings.level })
        .from(volantiniDownloadSettings)
        .where(eq(volantiniDownloadSettings.id, SETTINGS_ID));
      return row?.level ?? DEFAULT_LEVEL;
    },

    async setLevel(level) {
      await db
        .insert(volantiniDownloadSettings)
        .values({ id: SETTINGS_ID, level })
        .onConflictDoUpdate({ target: volantiniDownloadSettings.id, set: { level } });
    },
  };
}
