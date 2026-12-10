// When a retailer list is trusted, and when it or a saved partial build is
// too old. Pure: the store that keeps the list lives elsewhere.
import { categoryBySlug } from '../model/categories.ts';
import type { Retailer } from '../model/types.ts';
import type { BuildState, CatalogEntry } from './catalog.ts';

/** A list older than this is rebuilt. */
export const CATALOG_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
/** A saved partial build older than this starts over. */
export const CATALOG_MAX_RESUME_AGE = 2 * 24 * 60 * 60 * 1000;
/**
 * A new list shorter than this share of the current one is suspicious (dc
 * changed its pages, or refused many of them): the current one stays.
 */
export const CATALOG_MIN_KEEP = 0.8;

/** A finished build whose list is not trusted; the next one starts over. */
export class RejectedList extends Error {}

export const toRetailers = (entries: CatalogEntry[]): Retailer[] =>
  entries.flatMap(({ name, slug, imageUrl, categorySlug, kind }) => {
    const category = categoryBySlug(categorySlug);
    return category ? [{ name, slug, imageUrl, category, kind }] : [];
  });

/** The entries if the new list is trustworthy next to `currentCount`; else throws. */
export function acceptList(entries: CatalogEntry[], currentCount: number): CatalogEntry[] {
  // Counted as the app will show them: categories it doesn't know drop out.
  const usable = toRetailers(entries).length;
  if (usable === 0) throw new RejectedList('dc non ha dato nessuna insegna: riprova più tardi');
  if (currentCount > 0 && usable < currentCount * CATALOG_MIN_KEEP)
    throw new RejectedList(
      `il nuovo elenco ha solo ${usable} insegne contro ${currentCount}: forse dc è cambiato, tengo quello attuale`,
    );
  return entries;
}

export const isStale = (updatedAt: string | null, now: number): boolean =>
  !updatedAt || now - Date.parse(updatedAt) > CATALOG_MAX_AGE;

export const isResumable = (state: BuildState, now: number): boolean =>
  now - Date.parse(state.startedAt) < CATALOG_MAX_RESUME_AGE;
