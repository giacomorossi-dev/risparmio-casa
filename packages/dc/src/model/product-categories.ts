// Le categorie dei prodotti (Alimenti, Pulizia casa…): le crea l'utente e le dà
// ai prodotti dei preset per nome, così valgono in tutti i preset e per le voci
// di lista e acquisti, che ricordano il nome del prodotto che le ha trovate.
// Non sono le categorie dei volantini di dc (`categories.ts`).

import { foldWords } from './rules.ts';

/** I pastelli tra cui scegliere; le tinte stanno nel CSS del web. */
export const CATEGORY_COLORS = [
  'rosa',
  'pesca',
  'albicocca',
  'limone',
  'menta',
  'salvia',
  'acqua',
  'cielo',
  'pervinca',
  'lavanda',
  'sabbia',
  'grigio',
] as const;
export type CategoryColor = (typeof CATEGORY_COLORS)[number];

/** Le icone Lucide tra cui scegliere, col nome in kebab-case. */
export const CATEGORY_ICONS = [
  'tag',
  'shopping-basket',
  'carrot',
  'apple',
  'banana',
  'cherry',
  'grape',
  'citrus',
  'salad',
  'beef',
  'drumstick',
  'ham',
  'fish',
  'egg',
  'milk',
  'croissant',
  'wheat',
  'sandwich',
  'pizza',
  'soup',
  'cooking-pot',
  'utensils',
  'cookie',
  'candy',
  'cake-slice',
  'ice-cream-cone',
  'popcorn',
  'snowflake',
  'coffee',
  'cup-soda',
  'glass-water',
  'beer',
  'wine',
  'baby',
  'dog',
  'cat',
  'paw-print',
  'spray-can',
  'washing-machine',
  'brush-cleaning',
  'sparkles',
  'droplets',
  'bath',
  'shower-head',
  'toilet',
  'pill',
  'heart-pulse',
  'shirt',
  'house',
  'lightbulb',
  'battery',
  'package',
  'gift',
  'leaf',
  'flower',
] as const;
export type CategoryIcon = (typeof CATEGORY_ICONS)[number];

export const MAX_CATEGORIES = 25;
export const MAX_CATEGORY_NAME = 40;
export const MAX_CATEGORY_ASSIGNMENTS = 5000;

export interface ProductCategory {
  /** Lo sceglie il browser, come per i preset. */
  id: string;
  name: string;
  icon: CategoryIcon;
  color: CategoryColor;
}

export interface ProductCategories {
  list: ProductCategory[];
  /** Nome del prodotto (`productKey`) → id della categoria. */
  byProduct: Record<string, string>;
}

export const NO_CATEGORIES: ProductCategories = { list: [], byProduct: {} };

/** La chiave di un nome di prodotto: la stessa regola di `sameRuleName`. */
export const productKey = (name: string): string => foldWords(name).join(' ');

/** Due nomi di categoria uguali senza maiuscole, accenti e punteggiatura. */
export const sameCategoryName = (a: string, b: string): boolean => productKey(a) === productKey(b);

export function categoryOf(
  c: ProductCategories,
  productName: string | undefined,
): ProductCategory | null {
  if (productName === undefined) return null;
  const id = c.byProduct[productKey(productName)];
  return id === undefined ? null : (c.list.find((cat) => cat.id === id) ?? null);
}

/** Dà a un prodotto una categoria, o gliela toglie con `null`. */
export function assignCategory(
  c: ProductCategories,
  productName: string,
  id: string | null,
): ProductCategories {
  const key = productKey(productName);
  const { [key]: _old, ...rest } = c.byProduct;
  return { ...c, byProduct: id === null ? rest : { ...rest, [key]: id } };
}

/**
 * Un prodotto rinominato: il nome nuovo prende la categoria del vecchio, se
 * non ne ha già una. Il vecchio la tiene: voci in lista, acquisti o altri
 * preset possono usarlo ancora.
 */
export function renameProduct(c: ProductCategories, from: string, to: string): ProductCategories {
  const id = c.byProduct[productKey(from)];
  if (id === undefined || c.byProduct[productKey(to)] !== undefined) return c;
  return assignCategory(c, to, id);
}

/** Sostituisce la categoria con lo stesso id, o la aggiunge in fondo. */
export function upsertCategory(c: ProductCategories, cat: ProductCategory): ProductCategories {
  const at = c.list.findIndex((x) => x.id === cat.id);
  const list = at === -1 ? [...c.list, cat] : c.list.map((x, i) => (i === at ? cat : x));
  return { ...c, list };
}

/** Cancella una categoria e le sue assegnazioni: i prodotti restano senza. */
export function removeCategory(c: ProductCategories, id: string): ProductCategories {
  return {
    list: c.list.filter((x) => x.id !== id),
    byProduct: Object.fromEntries(Object.entries(c.byProduct).filter(([, v]) => v !== id)),
  };
}

export const sortedCategories = (list: readonly ProductCategory[]): ProductCategory[] =>
  [...list].sort((a, b) => a.name.localeCompare(b.name, 'it'));

/**
 * Le voci divise per categoria: categorie in ordine alfabetico, senza
 * categoria (`null`) in fondo, dentro ogni gruppo l'ordine di partenza.
 */
export function groupByCategory<T>(
  items: readonly T[],
  productNameOf: (item: T) => string | undefined,
  c: ProductCategories,
): { category: ProductCategory | null; items: T[] }[] {
  const byId = new Map<string, T[]>();
  const none: T[] = [];
  for (const item of items) {
    const cat = categoryOf(c, productNameOf(item));
    if (!cat) none.push(item);
    else byId.set(cat.id, [...(byId.get(cat.id) ?? []), item]);
  }
  const groups: { category: ProductCategory | null; items: T[] }[] = sortedCategories(c.list)
    .filter((cat) => byId.has(cat.id))
    .map((cat) => ({ category: cat, items: byId.get(cat.id) ?? [] }));
  return none.length > 0 ? [...groups, { category: null, items: none }] : groups;
}

/** Per cominciare: si aggiungono con un tocco e poi si cambiano come le altre. */
export const EXAMPLE_CATEGORIES: Omit<ProductCategory, 'id'>[] = [
  { name: 'Alimenti', icon: 'carrot', color: 'menta' },
  { name: 'Bevande', icon: 'cup-soda', color: 'cielo' },
  { name: 'Surgelati', icon: 'snowflake', color: 'acqua' },
  { name: 'Pulizia casa', icon: 'spray-can', color: 'lavanda' },
  { name: 'Igiene personale', icon: 'droplets', color: 'rosa' },
  { name: 'Animali', icon: 'paw-print', color: 'albicocca' },
];
