// Presets: a reusable set of retailers and products to search for, saved in
// the browser. The place is not part of a preset: it lives in the topbar.
import type { Place, ProductQuery, Retailer } from './types.ts';

export interface Preset {
  id: string;
  name: string;
  /** Retailer slugs ("conad-city"): names and logos come from the list. */
  retailers: string[];
  products: ProductQuery[];
  /**
   * Retailers of presets saved before slugs, by name: matched against the
   * list once it loads (resolveLegacyRetailers), dropped on the next save.
   */
  legacyRetailerNames?: string[];
  createdAt: number;
  updatedAt: number;
}

/** What the preset editor edits. */
export type PresetDraft = Pick<Preset, 'name' | 'retailers' | 'products'>;

export const EMPTY_DRAFT: PresetDraft = {
  name: '',
  retailers: [],
  products: [],
};

/** A preset as any version of the app may have saved it. */
interface StoredPreset {
  id: string;
  name: string;
  retailers?: string[];
  /** Before slugs: the selected retailers, with a slug once it existed. */
  flyers?: { name: string; slug?: string }[];
  products?: ProductQuery[];
  legacyRetailerNames?: string[];
  /** Before the place moved to the topbar. */
  place?: Place | null;
  createdAt: number;
  updatedAt: number;
}

/**
 * A saved preset in the current shape. Fields of older versions (place,
 * city, citySlug, legacyCity, default) are dropped.
 */
export function migratePreset(p: StoredPreset): Preset {
  const flyers = p.flyers ?? [];
  const retailers = [
    ...new Set([...(p.retailers ?? []), ...flyers.flatMap((f) => (f.slug ? [f.slug] : []))]),
  ];
  const legacy = [
    ...(p.legacyRetailerNames ?? []),
    ...flyers.filter((f) => !f.slug).map((f) => f.name),
  ];
  return {
    id: p.id,
    name: p.name,
    retailers,
    products: p.products ?? [],
    ...(legacy.length > 0 && { legacyRetailerNames: legacy }),
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

const parseStored = (raw: string | null): StoredPreset[] => {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Anything that isn't a preset is dropped rather than breaking the app.
    return parsed.filter(
      (p): p is StoredPreset =>
        typeof p === 'object' &&
        p !== null &&
        typeof p.id === 'string' &&
        typeof p.name === 'string',
    );
  } catch {
    return [];
  }
};

/** The presets in a saved JSON string: none when missing or unreadable. */
export const parsePresets = (raw: string | null): Preset[] => parseStored(raw).map(migratePreset);

/** The place a saved preset had, from versions that kept it in the preset. */
export function storedPresetPlace(raw: string | null, id: string | null): Place | null {
  const place = parseStored(raw).find((p) => p.id === id)?.place;
  return place && typeof place.lat === 'number' && typeof place.lng === 'number' ? place : null;
}

/** Matches the names of presets saved before slugs; unmatched ones are dropped. */
export function resolveLegacyRetailers(
  p: Preset,
  catalog: readonly Pick<Retailer, 'name' | 'slug'>[],
): Preset {
  if (!p.legacyRetailerNames) return p;
  const slugOf = new Map(catalog.map((r) => [r.name, r.slug]));
  const found = p.legacyRetailerNames.flatMap((n) => slugOf.get(n) ?? []);
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- resolved
  const { legacyRetailerNames, ...rest } = p;
  return { ...rest, retailers: [...new Set([...p.retailers, ...found])] };
}

/**
 * The retailers still in the list. While the list is empty (first build
 * running) nothing is known, so everything is kept.
 */
export const keepKnown = (slugs: string[], known: ReadonlySet<string>): string[] =>
  known.size === 0 ? slugs : slugs.filter((s) => known.has(s));

/** 16 byte a caso: da crypto se c'è (anche nelle pagine non sicure), se no da Math.random. */
const randomBytes = (): Uint8Array => {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function')
    return crypto.getRandomValues(bytes);
  for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  return bytes;
};

/**
 * Un id a caso, sempre un UUID v4 (l'API lo chiede per il carico in dispensa).
 * crypto.randomUUID c'è solo nelle pagine sicure: aprendo il sito in http da un altro
 * PC della rete non c'è, e lo si compone dai byte.
 */
export const randomId = (): string => {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
    return crypto.randomUUID();
  const b = randomBytes();
  b[6] = ((b[6] ?? 0) & 0x0f) | 0x40;
  b[8] = ((b[8] ?? 0) & 0x3f) | 0x80;
  const hex = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
};

export function createPreset(draft: PresetDraft, now = Date.now()): Preset {
  return {
    id: randomId(),
    name: draft.name.trim(),
    retailers: draft.retailers,
    products: draft.products,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * The preset with the editor's changes. Legacy names are gone after a save,
 * unless the list is still empty: then they could not be matched yet.
 */
export function applyDraft(
  p: Preset,
  draft: PresetDraft,
  known: ReadonlySet<string>,
  now = Date.now(),
): Preset {
  return {
    id: p.id,
    name: draft.name.trim(),
    retailers: keepKnown(draft.retailers, known),
    products: draft.products,
    ...(known.size === 0 &&
      p.legacyRetailerNames && { legacyRetailerNames: p.legacyRetailerNames }),
    createdAt: p.createdAt,
    updatedAt: now,
  };
}

const sameName = (a: string, b: string): boolean =>
  a.trim().toLocaleLowerCase('it') === b.trim().toLocaleLowerCase('it');

/** Whether another preset has this name, ignoring case and surrounding spaces. */
export const isNameTaken = (presets: readonly Preset[], name: string, exceptId?: string): boolean =>
  presets.some((p) => p.id !== exceptId && sameName(p.name, name));

/** "Copia di X", or "Copia di X (2)", "(3)"… when taken. */
export function copyName(presets: readonly Preset[], source: string): string {
  const base = `Copia di ${source.trim()}`;
  if (!isNameTaken(presets, base)) return base;
  for (let n = 2; ; n++) {
    const name = `${base} (${n})`;
    if (!isNameTaken(presets, name)) return name;
  }
}

/** The most recently updated preset: the next active one after a delete. */
export const mostRecent = (presets: readonly Preset[]): Preset | null =>
  presets.reduce<Preset | null>(
    (best, p) => (!best || p.updatedAt > best.updatedAt ? p : best),
    null,
  );

/** Presets by name, as the page and the select list them. */
export const byName = (presets: readonly Preset[]): Preset[] =>
  [...presets].sort((a, b) => a.name.localeCompare(b.name, 'it'));

/** "2 insegne · 1 prodotto". */
export const countsLabel = (retailers: number, products: number): string =>
  `${retailers} insegn${retailers === 1 ? 'a' : 'e'} · ${products} prodott${
    products === 1 ? 'o' : 'i'
  }`;
