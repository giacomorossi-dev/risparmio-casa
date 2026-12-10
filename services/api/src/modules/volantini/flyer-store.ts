// I volantini letti da dc, nel DB (volantini_flyers + volantini_flyer_products):
// un volantino cercato di nuovo non si riscarica, e si cancella FLYER_KEEP_DAYS
// giorni dopo l'ultima ricerca che l'ha usato. I download in corso sono condivisi
// per url: due ricerche sullo stesso volantino nuovo fanno un solo download.
import { type Database, schema } from '@rc/db';
import { categorySlug, type Flyer, type Product } from '@rc/dc/model';
import { type FlyerPage, fetchFlyerPage, ttlCache, untilAborted } from '@rc/dc/server';
import { asc, eq, lt } from 'drizzle-orm';

const { volantiniFlyers, volantiniFlyerProducts } = schema;

export const FLYER_KEEP_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;
/** Un volantino senza prodotti si riprova dopo un'ora (o dopo un riavvio). */
const EMPTY_TTL = 60 * 60 * 1000;
/** Righe per INSERT: sotto il limite di parametri di Postgres. */
const INSERT_CHUNK = 1000;

export interface FlyerStore {
  /** Dal DB (e "usato ora"), altrimenti da dc: salvato con tutti i prodotti se ne ha. */
  flyerPage(flyer: Flyer, signal?: AbortSignal): Promise<FlyerPage>;
  /** Cancella i volantini non usati da più di FLYER_KEEP_DAYS giorni; ritorna quanti. */
  deleteUnused(): Promise<number>;
}

export function createFlyerStore(
  db: Database,
  fetchPage: (url: string) => Promise<FlyerPage> = fetchFlyerPage,
  now: () => Date = () => new Date(),
): FlyerStore {
  /** Download (o lettura dal DB) in corso, per url. */
  /** Volantini letti senza prodotti: solo in memoria, mai nel DB. */
  const empties = ttlCache<FlyerPage>(EMPTY_TTL, () => now().getTime());
  const inFlight = new Map<string, Promise<FlyerPage>>();

  const readSaved = async (url: string): Promise<FlyerPage | null> => {
    const [row] = await db
      .update(volantiniFlyers)
      .set({ lastUsedAt: now() })
      .where(eq(volantiniFlyers.url, url))
      .returning({ id: volantiniFlyers.id, validUntil: volantiniFlyers.validUntil });
    if (!row) return null;
    const rows = await db
      .select()
      .from(volantiniFlyerProducts)
      .where(eq(volantiniFlyerProducts.flyerId, row.id))
      .orderBy(asc(volantiniFlyerProducts.position));
    const products: Product[] = rows.map((r) => ({
      name: r.name,
      imageUrl: r.imageUrl,
      price: r.price,
    }));
    return { products, validUntil: row.validUntil };
  };

  const save = async (flyer: Flyer, url: string, page: FlyerPage): Promise<void> => {
    const at = now();
    await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(volantiniFlyers)
        .values({
          url,
          retailerSlug: flyer.slug ?? null,
          retailerName: flyer.name,
          title: flyer.title ?? null,
          imageUrl: flyer.imageUrl,
          categorySlug: categorySlug(flyer.category),
          validUntil: page.validUntil,
          readAt: at,
          lastUsedAt: at,
        })
        .onConflictDoNothing({ target: volantiniFlyers.url })
        .returning({ id: volantiniFlyers.id });
      if (!row) return; // già salvato da qualcun altro: i prodotti ci sono
      const values = page.products.map((p, position) => ({
        flyerId: row.id,
        position,
        name: p.name,
        price: p.price,
        imageUrl: p.imageUrl,
      }));
      for (let i = 0; i < values.length; i += INSERT_CHUNK) {
        await tx.insert(volantiniFlyerProducts).values(values.slice(i, i + INSERT_CHUNK));
      }
    });
  };

  const load = async (flyer: Flyer, url: string): Promise<FlyerPage> => {
    const saved = await readSaved(url);
    if (saved) return saved;
    const page = await empties.get(url, () => fetchPage(url));
    if (page.products.length > 0) {
      empties.delete(url);
      await save(flyer, url, page);
    }
    return page;
  };

  return {
    async flyerPage(flyer, signal) {
      const url = flyer.url;
      if (!url) return { products: [], validUntil: null };
      let pending = inFlight.get(url);
      if (!pending) {
        pending = load(flyer, url).finally(() => inFlight.delete(url));
        inFlight.set(url, pending);
      }
      return untilAborted(pending, signal);
    },

    async deleteUnused() {
      const cutoff = new Date(now().getTime() - FLYER_KEEP_DAYS * DAY);
      const deleted = await db
        .delete(volantiniFlyers)
        .where(lt(volantiniFlyers.lastUsedAt, cutoff))
        .returning({ id: volantiniFlyers.id });
      return deleted.length;
    },
  };
}
