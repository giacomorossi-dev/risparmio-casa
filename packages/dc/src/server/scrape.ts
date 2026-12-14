// Which flyers are near a place: the selected retailers' flyers, by category.
import { type Category, categoryBySlug, categorySlug } from '../model/categories.ts';
import type { Flyer, Place } from '../model/types.ts';
import { normalize } from './http.ts';

export type NearbyFlyers = (place: Place, category: Category) => Promise<Flyer[]>;

export interface FoundFlyers {
  flyers: Flyer[];
  /** Slugs of the categories that were read. */
  readCategories: string[];
  errors: string[];
}

/**
 * The selected retailers' flyers near the place. A category that can't be
 * read becomes an error; the others still count.
 */
export async function findFlyers(
  place: Place,
  retailers: Flyer[],
  nearbyFlyers: NearbyFlyers,
): Promise<FoundFlyers> {
  // Retailers are matched exactly by slug ("Conad" no longer pulls in Conad
  // City); presets saved before slugs existed fall back to the exact name.
  const slugs = new Set(retailers.flatMap((r) => (r.slug ? [r.slug] : [])));
  const names = new Set(retailers.filter((r) => !r.slug).map((r) => normalize(r.name)));
  // Only the categories of the selected retailers (presets may hold older
  // category names: go by slug).
  const categories = new Set(
    retailers.flatMap((r) => categoryBySlug(categorySlug(r.category)) ?? []),
  );
  const found: FoundFlyers = { flyers: [], readCategories: [], errors: [] };
  for (const category of categories) {
    try {
      const flyers = await nearbyFlyers(place, category);
      found.flyers.push(
        ...flyers.filter((f) => (f.slug && slugs.has(f.slug)) || names.has(normalize(f.name))),
      );
      found.readCategories.push(categorySlug(category));
    } catch (err) {
      console.warn(`Categoria ${category.name} non letta:`, err);
      found.errors.push(`Categoria ${category.name} non letta: ${String(err)}`);
    }
  }
  return found;
}
