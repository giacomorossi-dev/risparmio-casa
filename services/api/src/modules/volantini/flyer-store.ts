// I volantini di dc nel DB: la scansione di una località li salva (volantini_flyers)
// e li collega alla località (volantini_place_flyers); quelli scaduti da più di
// FLYER_KEEP_DAYS giorni si cancellano, con prodotti e collegamenti.
import { type Database, schema } from '@rc/db';
import {
  BASE_URL,
  categoryBySlug,
  categorySlug,
  compileRules,
  type Flyer,
  isPastExpiry,
  type ProductQuery,
  romeDay,
  type SavedFlyer,
  type SearchResult,
} from '@rc/dc/model';
import { type FoundFlyers, filterProducts, flyerIdOf, normalize } from '@rc/dc/server';
import { and, asc, eq, inArray, isNull, lt, or, sql } from 'drizzle-orm';

const { volantiniFlyers, volantiniFlyerProducts, volantiniPlaceFlyers, volantiniPresets } = schema;

export const FLYER_KEEP_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;

/** Le insegne del preset, con lo stesso confronto di findFlyers: slug, oppure nome esatto normalizzato. */
export function chosenRetailer(
  retailers: Flyer[],
): (f: { retailerSlug: string | null; retailerName: string }) => boolean {
  const slugs = new Set(retailers.flatMap((r) => (r.slug ? [r.slug] : [])));
  const names = new Set(retailers.filter((r) => !r.slug).map((r) => normalize(r.name)));
  return (f) =>
    (f.retailerSlug !== null && slugs.has(f.retailerSlug)) || names.has(normalize(f.retailerName));
}

export interface FlyerStore {
  /**
   * Salva i volantini trovati e aggiorna i collegamenti della località per le
   * categorie lette. Ritorna l'ora della scansione (ISO).
   */
  saveScan(scan: { placeKey: string; retailers: Flyer[]; found: FoundFlyers }): Promise<string>;
  /** I volantini della località, delle insegne scelte, con l'ultima scansione. */
  listForPlace(
    placeKey: string,
    retailers: Flyer[],
  ): Promise<{ scannedAt: string | null; flyers: SavedFlyer[] }>;
  /** Cerca i prodotti solo nei volantini già scaricati della località, senza rete né AI. */
  search(placeKey: string, retailers: Flyer[], products: ProductQuery[]): Promise<SearchResult>;
  /** Cancella i volantini scaduti da più di FLYER_KEEP_DAYS giorni; ritorna quanti. */
  deleteExpired(): Promise<number>;
  /**
   * Gli id da mettere in coda dopo una ricerca: idle non annullati a mano e in
   * errore, non scaduti, della località e delle insegne che i preset dell'utente
   * usano ancora (un'insegna tolta mentre la ricerca era in corso non entra);
   * nell'ordine dell'elenco.
   */
  toQueue(placeKey: string, retailers: Flyer[], userId: string): Promise<string[]>;
}

/** Quanti prodotti ha salvato ogni volantino, con una query sola; chi non ne ha non c'è. */
async function productCounts(db: Database, ids: string[]): Promise<Map<string, number>> {
  if (ids.length === 0) return new Map();
  const rows = await db
    .select({ flyerId: volantiniFlyerProducts.flyerId, n: sql<number>`count(*)::int` })
    .from(volantiniFlyerProducts)
    .where(inArray(volantiniFlyerProducts.flyerId, ids))
    .groupBy(volantiniFlyerProducts.flyerId);
  return new Map(rows.map((r) => [r.flyerId, r.n]));
}

/** L'indirizzo senza `sp`, che cambia da una località all'altra. */
function withoutSp(url: string): string {
  try {
    const u = new URL(url);
    u.searchParams.delete('sp');
    return u.toString();
  } catch {
    return url;
  }
}

type Tx = Parameters<Parameters<Database['transaction']>[0]>[0];
type Link = { flyerId: string; distance: string | null };

/** Salva le schede per dc_flyer_id (quelle senza flyerId si saltano); stato, pagine, scadenza, pubblicazione e prodotti restano come sono. */
async function upsertCards(tx: Tx, flyers: Flyer[], at: Date): Promise<Link[]> {
  const links = new Map<string, Link>();
  for (const flyer of flyers) {
    const dcFlyerId = flyer.url ? flyerIdOf(flyer.url) : null;
    if (!flyer.url || !dcFlyerId) continue;
    const card = {
      url: withoutSp(flyer.url),
      retailerSlug: flyer.slug ?? null,
      retailerName: flyer.name,
      title: flyer.title ?? null,
      imageUrl: flyer.imageUrl,
      categorySlug: categorySlug(flyer.category),
      validity: flyer.validity ?? null,
      lastSeenAt: at,
    };
    const [row] = await tx
      .insert(volantiniFlyers)
      .values({ dcFlyerId, ...card })
      .onConflictDoUpdate({ target: volantiniFlyers.dcFlyerId, set: card })
      .returning({ id: volantiniFlyers.id });
    if (row) links.set(dcFlyerId, { flyerId: row.id, distance: flyer.distance ?? null });
  }
  return [...links.values()];
}

/** Toglie i collegamenti della località ai volantini delle insegne scelte, nelle categorie lette. */
async function unlinkStale(
  tx: Tx,
  placeKey: string,
  readCategories: string[],
  isChosen: ReturnType<typeof chosenRetailer>,
): Promise<void> {
  if (readCategories.length === 0) return;
  const linked = await tx
    .select({
      flyerId: volantiniFlyers.id,
      retailerSlug: volantiniFlyers.retailerSlug,
      retailerName: volantiniFlyers.retailerName,
    })
    .from(volantiniPlaceFlyers)
    .innerJoin(volantiniFlyers, eq(volantiniFlyers.id, volantiniPlaceFlyers.flyerId))
    .where(
      and(
        eq(volantiniPlaceFlyers.placeKey, placeKey),
        inArray(volantiniFlyers.categorySlug, readCategories),
      ),
    );
  const stale = linked.filter(isChosen).map((l) => l.flyerId);
  if (stale.length === 0) return;
  await tx
    .delete(volantiniPlaceFlyers)
    .where(
      and(
        eq(volantiniPlaceFlyers.placeKey, placeKey),
        inArray(volantiniPlaceFlyers.flyerId, stale),
      ),
    );
}

/** I volantini collegati alla località, delle insegne scelte, per insegna e titolo. */
async function linkedFlyers(
  db: Database,
  placeKey: string,
  isChosen: ReturnType<typeof chosenRetailer>,
) {
  const rows = await db
    .select({
      flyer: volantiniFlyers,
      distance: volantiniPlaceFlyers.distance,
      seenAt: volantiniPlaceFlyers.seenAt,
    })
    .from(volantiniPlaceFlyers)
    .innerJoin(volantiniFlyers, eq(volantiniFlyers.id, volantiniPlaceFlyers.flyerId))
    .where(eq(volantiniPlaceFlyers.placeKey, placeKey))
    .orderBy(asc(volantiniFlyers.retailerName), asc(volantiniFlyers.title));
  return rows.filter((r) => isChosen(r.flyer));
}

export function createFlyerStore(db: Database, now: () => Date = () => new Date()): FlyerStore {
  return {
    async saveScan({ placeKey, retailers, found }) {
      const at = now();
      await db.transaction(async (tx) => {
        const links = await upsertCards(tx, found.flyers, at);
        await unlinkStale(tx, placeKey, found.readCategories, chosenRetailer(retailers));
        if (links.length === 0) return;
        await tx
          .insert(volantiniPlaceFlyers)
          .values(links.map((l) => ({ placeKey, ...l, seenAt: at })))
          .onConflictDoUpdate({
            target: [volantiniPlaceFlyers.placeKey, volantiniPlaceFlyers.flyerId],
            set: { distance: sql`excluded.distance`, seenAt: sql`excluded.seen_at` },
          });
      });
      return at.toISOString();
    },

    async toQueue(placeKey, retailers, userId) {
      const at = now();
      const presets = await db
        .select({ retailers: volantiniPresets.retailers })
        .from(volantiniPresets)
        .where(eq(volantiniPresets.userId, userId));
      const inPresets = new Set(presets.flatMap((p) => p.retailers));
      const still = retailers.filter((r) => r.slug !== undefined && inPresets.has(r.slug));
      if (still.length === 0) return [];
      const rows = await linkedFlyers(db, placeKey, chosenRetailer(still));
      return rows
        .map((r) => r.flyer)
        .filter(
          (f) =>
            ((f.status === 'idle' && f.cancelledAt === null) || f.status === 'error') &&
            !isPastExpiry(f.expiresOn, at),
        )
        .map((f) => f.id);
    },

    async listForPlace(placeKey, retailers) {
      const at = now();
      const isChosen = chosenRetailer(retailers);
      const rows = await linkedFlyers(db, placeKey, isChosen);
      const latest = rows.reduce<Date | null>(
        (best, r) => (best === null || r.seenAt > best ? r.seenAt : best),
        null,
      );
      const counts = await productCounts(
        db,
        rows.map((r) => r.flyer.id),
      );
      return {
        scannedAt: latest?.toISOString() ?? null,
        flyers: rows.map(({ flyer, distance }) => ({
          id: flyer.id,
          url: flyer.url,
          retailerSlug: flyer.retailerSlug,
          retailerName: flyer.retailerName,
          title: flyer.title,
          imageUrl: flyer.imageUrl,
          validity: flyer.validity,
          expiresOn: flyer.expiresOn,
          distance,
          status: flyer.status,
          error: flyer.error,
          pagesRead: flyer.pagesRead,
          pagesTotal: flyer.pagesTotal,
          productCount: counts.get(flyer.id) ?? 0,
          expired: isPastExpiry(flyer.expiresOn, at),
          skippedFromPage: flyer.skippedFromPage,
          cancelled: flyer.cancelledAt !== null,
        })),
      };
    },

    async search(placeKey, retailers, products) {
      const at = now();
      const linked = await linkedFlyers(db, placeKey, chosenRetailer(retailers));
      const downloaded = linked.filter((r) => r.flyer.status === 'downloaded');
      const notDownloaded = linked.filter(
        (r) => r.flyer.status !== 'downloaded' && !isPastExpiry(r.flyer.expiresOn, at),
      ).length;
      if (downloaded.length === 0) return { flyers: [], notDownloaded };

      const stored = await db
        .select()
        .from(volantiniFlyerProducts)
        .where(
          inArray(
            volantiniFlyerProducts.flyerId,
            downloaded.map((r) => r.flyer.id),
          ),
        )
        .orderBy(asc(volantiniFlyerProducts.page), asc(volantiniFlyerProducts.position));
      const byFlyer = new Map<string, typeof stored>();
      for (const p of stored) byFlyer.set(p.flyerId, [...(byFlyer.get(p.flyerId) ?? []), p]);
      const rules = compileRules(products);

      const flyers = downloaded.map(({ flyer, distance }): Flyer => {
        const page = {
          validUntil: flyer.expiresOn,
          products: (byFlyer.get(flyer.id) ?? []).map((p) => ({
            name: p.name,
            imageUrl: null,
            price: p.price,
            page: p.page,
          })),
        };
        return {
          name: flyer.retailerName,
          ...(flyer.retailerSlug && { slug: flyer.retailerSlug }),
          url: flyer.url,
          imageUrl: flyer.imageUrl,
          category: categoryBySlug(flyer.categorySlug) ?? {
            name: flyer.categorySlug,
            url: `${BASE_URL}/${flyer.categorySlug}`,
          },
          ...(flyer.title && { title: flyer.title }),
          ...(flyer.validity && { validity: flyer.validity }),
          ...(distance && { distance }),
          ...(flyer.expiresOn && { validUntil: flyer.expiresOn }),
          products: filterProducts(page, rules).products,
        };
      });
      return { flyers, notDownloaded };
    },

    async deleteExpired() {
      const at = now();
      const cutoffDay = romeDay(new Date(at.getTime() - FLYER_KEEP_DAYS * DAY));
      const cutoffSeen = new Date(at.getTime() - FLYER_KEEP_DAYS * DAY);
      const deleted = await db
        .delete(volantiniFlyers)
        .where(
          or(
            lt(volantiniFlyers.expiresOn, cutoffDay),
            and(isNull(volantiniFlyers.expiresOn), lt(volantiniFlyers.lastSeenAt, cutoffSeen)),
          ),
        )
        .returning({ id: volantiniFlyers.id });
      return deleted.length;
    },
  };
}
