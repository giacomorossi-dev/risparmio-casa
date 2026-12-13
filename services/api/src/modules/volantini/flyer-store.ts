// I volantini di dc nel DB: la scansione di una località li salva (volantini_flyers)
// e li collega alla località (volantini_place_flyers); quelli scaduti da più di
// FLYER_KEEP_DAYS giorni si cancellano, con prodotti e collegamenti.
import { type Database, schema } from '@rc/db';
import { categorySlug, type Flyer, isPastExpiry, romeDay, type SavedFlyer } from '@rc/dc/model';
import { type FoundFlyers, flyerIdOf, normalize } from '@rc/dc/server';
import { and, asc, eq, inArray, isNull, lt, or, sql } from 'drizzle-orm';

const { volantiniFlyers, volantiniPlaceFlyers } = schema;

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
  /** Salva i volantini trovati e aggiorna i collegamenti della località per le categorie lette. */
  saveScan(scan: { placeKey: string; retailers: Flyer[]; found: FoundFlyers }): Promise<void>;
  /** I volantini della località, delle insegne scelte, con l'ultima scansione. */
  listForPlace(
    placeKey: string,
    retailers: Flyer[],
  ): Promise<{ scannedAt: string | null; flyers: SavedFlyer[] }>;
  /** Cancella i volantini scaduti da più di FLYER_KEEP_DAYS giorni; ritorna quanti. */
  deleteExpired(): Promise<number>;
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
    },

    async listForPlace(placeKey, retailers) {
      const at = now();
      const isChosen = chosenRetailer(retailers);
      const rows = (
        await db
          .select({
            flyer: volantiniFlyers,
            distance: volantiniPlaceFlyers.distance,
            seenAt: volantiniPlaceFlyers.seenAt,
          })
          .from(volantiniPlaceFlyers)
          .innerJoin(volantiniFlyers, eq(volantiniFlyers.id, volantiniPlaceFlyers.flyerId))
          .where(eq(volantiniPlaceFlyers.placeKey, placeKey))
          .orderBy(asc(volantiniFlyers.retailerName), asc(volantiniFlyers.title))
      ).filter((r) => isChosen(r.flyer));
      const latest = rows.reduce<Date | null>(
        (best, r) => (best === null || r.seenAt > best ? r.seenAt : best),
        null,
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
          expired: isPastExpiry(flyer.expiresOn, at),
        })),
      };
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
