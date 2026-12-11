// The search stream: the selected retailers' flyers near a place, each with
// the products matching the queries, streamed as they are read.
import { type Category, categoryBySlug, categorySlug } from '../model/categories.ts';
import type { Flyer, Place, ProductQuery, ScrapeMessage } from '../model/types.ts';
import {
  type FlyerPage,
  filterProducts,
  type NormalizedQuery,
  normalizeQueries,
} from './flyers.ts';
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
  const matched = yield* matchingFlyers(place, retailers, deps, signal);
  if (signal?.aborted) return;
  yield { total: matched.length };

  for (const flyer of matched) {
    if (signal?.aborted) return;
    const message = await readFlyer(flyer, queries, deps, signal);
    if (!message) return;
    yield message;
  }
}

/**
 * The selected retailers' flyers near the place. A category that can't be
 * read becomes an error message; the others still count.
 */
async function* matchingFlyers(
  place: Place,
  retailers: Flyer[],
  deps: ScrapeDeps,
  signal?: AbortSignal,
): AsyncGenerator<ScrapeMessage, Flyer[]> {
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
    if (signal?.aborted) break;
    try {
      const flyers = await deps.nearbyFlyers(place, category);
      matched.push(
        ...flyers.filter((f) => (f.slug && slugs.has(f.slug)) || names.has(normalize(f.name))),
      );
    } catch (err) {
      if (signal?.aborted) break;
      console.warn(`Categoria ${category.name} non letta:`, err);
      yield { error: `Categoria ${category.name} non letta: ${String(err)}` };
    }
  }
  return matched;
}

/** A flyer with the products matching the queries, or why it couldn't be read; null once cancelled. */
async function readFlyer(
  flyer: Flyer,
  queries: NormalizedQuery[],
  deps: ScrapeDeps,
  signal?: AbortSignal,
): Promise<ScrapeMessage | null> {
  try {
    const { products: found, validUntil } = filterProducts(
      await deps.flyerPage(flyer, signal),
      queries,
    );
    if (signal?.aborted) return null;
    return { flyer: { ...flyer, products: found, ...(validUntil && { validUntil }) } };
  } catch (err) {
    if (signal?.aborted) return null;
    console.warn(`Volantino non letto: ${flyer.url}`, err);
    return { flyerError: { name: flyer.name, url: flyer.url ?? '', error: String(err) } };
  }
}
