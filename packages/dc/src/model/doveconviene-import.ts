// One-time import of dove-conviene's browser data (its localStorage keys).
import { parsePlace } from './places.ts';
import {
  mostRecent,
  type Preset,
  parsePresets,
  resolveLegacyRetailers,
  storedPresetPlace,
} from './presets.ts';
import { initialShoppingList, type ShoppingItem } from './shopping.ts';
import type { Place, Retailer } from './types.ts';

export const DOVE_CONVIENE_KEYS = {
  presets: 'dove-conviene:presets',
  activePreset: 'dove-conviene:active-preset',
  shoppingList: 'dove-conviene:shopping-list',
  lists: 'dove-conviene:lists',
  place: 'dove-conviene:place',
} as const;

export interface DoveConvieneData {
  /** Almeno una chiave dove-conviene:* con un valore stringa. */
  hasData: boolean;
  presets: Preset[];
  activePresetId: string | null;
  place: Place | null;
  shoppingList: ShoppingItem[];
  /** Insegne di preset vecchi che l'elenco non riconosce (verranno perse). */
  unresolved: { preset: string; names: string[] }[];
  /** Ci sono preset vecchi da risolvere ma l'elenco insegne è vuoto. */
  needsCatalog: boolean;
}

/**
 * What dove-conviene shows at startup, from its exported localStorage:
 * presets (legacy retailer names matched against the catalog), the active
 * preset, the shopping list (or the old named lists) and the place.
 * Values that aren't strings are ignored.
 */
export function readDoveConvieneExport(
  raw: Readonly<Record<string, unknown>>,
  catalog: readonly Pick<Retailer, 'name' | 'slug'>[],
  now = Date.now(),
): DoveConvieneData {
  const read = (key: string): string | null => {
    const v = raw[key];
    return typeof v === 'string' ? v : null;
  };
  const presetsRaw = read(DOVE_CONVIENE_KEYS.presets);
  const activeRaw = read(DOVE_CONVIENE_KEYS.activePreset);

  const parsed = parsePresets(presetsRaw);
  const hasLegacy = parsed.some((p) => p.legacyRetailerNames);
  const needsCatalog = hasLegacy && catalog.length === 0;

  const known = new Set(catalog.map((r) => r.name));
  const unresolved = needsCatalog
    ? []
    : parsed.flatMap((p) => {
        const names = (p.legacyRetailerNames ?? []).filter((n) => !known.has(n));
        return names.length > 0 ? [{ preset: p.name, names }] : [];
      });
  const presets =
    catalog.length === 0 ? parsed : parsed.map((p) => resolveLegacyRetailers(p, catalog));

  const activePresetId =
    (activeRaw !== null && presets.some((p) => p.id === activeRaw)
      ? activeRaw
      : mostRecent(presets)?.id) ?? null;

  return {
    hasData: Object.values(DOVE_CONVIENE_KEYS).some((key) => typeof raw[key] === 'string'),
    presets,
    activePresetId,
    place:
      parsePlace(read(DOVE_CONVIENE_KEYS.place)) ?? storedPresetPlace(presetsRaw, activePresetId),
    shoppingList: initialShoppingList(
      read(DOVE_CONVIENE_KEYS.shoppingList),
      read(DOVE_CONVIENE_KEYS.lists),
      now,
    ),
    unresolved,
    needsCatalog,
  };
}
