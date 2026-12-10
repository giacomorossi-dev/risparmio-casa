// The search stream: the selected retailers' flyers near a place, each with
// the products matching the queries, streamed as they are read.
import { type Category, categoryBySlug, categorySlug } from '../model/categories.ts';
import type { Flyer, Place, ProductQuery, ScrapeMessage } from '../model/types.ts';
import { type FlyerPage, filterProducts, normalizeQueries } from './flyers.ts';
import { normalize } from './http.ts';

/** Where the search reads from; the API passes its DB-backed readers, tests fakes. */
export interface ScrapeDeps {
  nearbyFlyers: (place: Place, category: Category) => Promise<Flyer[]>;
  /** The whole page of a flyer (the API takes it from the DB or from dc). */
  flyerPage: (flyer: Flyer, signal?: AbortSignal) => Promise<FlyerPage>;
}

/**
 * One message per flyer read (or not read: one failure doesn't stop the
 * search). Stops as soon as `signal` aborts, e.g. when the page goes away.
 */
export async function* scrapeFlyersStream(
  place: Place,
  retailers: Flyer[],
  products: ProductQuery[],
  deps: ScrapeDeps,
  signal?: AbortSignal,
): AsyncGenerator<ScrapeMessage> {
  const queries = normalizeQueries(products);
  // Retailers are matched exactly by slug ("Conad" no longer pulls in Conad
  // City); presets saved before slugs existed fall back to the exact name.
  const slugs = new Set(retailers.flatMap((r) => (r.slug ? [r.slug] : [])));
  const names = new Set(retailers.filter((r) => !r.slug).map((r) => normalize(r.name)));
  // Only the categories of the selected retailers (presets may hold older
  // category names: go by slug).
  const categories = new Set(
    retailers.flatMap((r) => categoryBySlug(categorySlug(r.category)) ?? []),
  );
  const matched: Flyer[] = [];
  for (const category of categories) {
    if (signal?.aborted) return;
    try {
      const flyers = await deps.nearbyFlyers(place, category);
      matched.push(
        ...flyers.filter((f) => (f.slug && slugs.has(f.slug)) || names.has(normalize(f.name))),
      );
    } catch (err) {
      if (signal?.aborted) return;
      console.warn(`Categoria ${category.name} non letta:`, err);
      yield { error: `Categoria ${category.name} non letta: ${String(err)}` };
    }
  }

  if (signal?.aborted) return;
  yield { total: matched.length };

  for (const flyer of matched) {
    if (signal?.aborted) return;
    try {
      const { products: found, validUntil } = filterProducts(
        await deps.flyerPage(flyer, signal),
        queries,
      );
      if (signal?.aborted) return;
      yield {
        flyer: { ...flyer, products: found, ...(validUntil && { validUntil }) },
      };
    } catch (err) {
      if (signal?.aborted) return;
      console.warn(`Volantino non letto: ${flyer.url}`, err);
      yield {
        flyerError: {
          name: flyer.name,
          url: flyer.url ?? '',
          error: String(err),
        },
      };
    }
  }
}
