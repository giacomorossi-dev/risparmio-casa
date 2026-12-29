// Dove si compra: un'insegna dei Volantini (lo slug e il nome) o un negozio scritto a mano,
// che nell'elenco non c'è (Amazon, il mercato). Gli ultimi usati si ricordano nel browser:
// il primo è il negozio di partenza di un carico.
import { findRetailers, POPULAR_RETAILERS } from '../../volantini/lib/retailers.ts';

export interface StoreRef {
  name: string;
  /** l'insegna dei Volantini; senza, un negozio scritto a mano */
  retailerSlug?: string;
}

/** Un negozio da scegliere: con il logo, se è un'insegna. */
export interface StoreOption extends StoreRef {
  imageUrl?: string | undefined;
  /** la voce «Usa «X»» per un negozio che non c'è */
  create?: boolean | undefined;
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/** Lo stesso negozio: la stessa insegna, o lo stesso nome se non ne ha una. */
export const storeKey = (s: StoreRef): string =>
  s.retailerSlug ? `insegna:${s.retailerSlug}` : `nome:${fold(s.name)}`;

export const sameStore = (a: StoreRef, b: StoreRef): boolean => storeKey(a) === storeKey(b);

/** Solo nome e insegna: quello che si salva. */
export const storeRef = (s: StoreRef): StoreRef =>
  s.retailerSlug ? { name: s.name, retailerSlug: s.retailerSlug } : { name: s.name };

const RECENT_KEY = 'rc:dispensa:negozi';
const MAX_RECENT = 5;

const isStoreRef = (v: unknown): v is StoreRef =>
  typeof v === 'object' &&
  v !== null &&
  typeof (v as StoreRef).name === 'string' &&
  (v as StoreRef).name.trim() !== '' &&
  ((v as StoreRef).retailerSlug === undefined || typeof (v as StoreRef).retailerSlug === 'string');

/** Gli ultimi negozi usati, dal più recente; un valore rovinato si scarta. */
export function readRecentStores(): StoreRef[] {
  try {
    const raw = JSON.parse(window.localStorage.getItem(RECENT_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter(isStoreRef).slice(0, MAX_RECENT).map(storeRef) : [];
  } catch {
    return [];
  }
}

/** Un negozio appena usato va in cima agli ultimi. */
export function rememberStore(store: StoreRef): void {
  const next = [storeRef(store), ...readRecentStores().filter((s) => !sameStore(s, store))];
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next.slice(0, MAX_RECENT)));
  } catch {
    // Senza localStorage (navigazione privata piena) si riparte ogni volta da nessuno.
  }
}

const MAX_RESULTS = 50;

/**
 * Le voci del menu dei negozi. Senza ricerca gli ultimi usati e poi le catene più diffuse;
 * cercando, le insegne il cui nome contiene la ricerca (prima quelle che cominciano così,
 * come nei preset) e, se nessuna si chiama proprio così, in fondo «Usa «X»».
 */
export function storeOptions(
  retailers: readonly StoreOption[],
  recent: readonly StoreRef[],
  query: string,
): StoreOption[] {
  const q = query.trim();
  if (q === '') {
    const bySlug = new Map(retailers.map((r) => [r.retailerSlug, r]));
    const withLogo = (s: StoreRef): StoreOption =>
      (s.retailerSlug && bySlug.get(s.retailerSlug)) || s;
    const popular = POPULAR_RETAILERS.flatMap((slug) => bySlug.get(slug) ?? []);
    const first = recent.map(withLogo);
    return [...first, ...popular.filter((p) => !first.some((s) => sameStore(s, p)))];
  }
  const found = findRetailers([...recent.filter((s) => !s.retailerSlug), ...retailers], q).slice(
    0,
    MAX_RESULTS,
  );
  const exact = found.some((s) => fold(s.name) === fold(q));
  return exact ? found : [...found, { name: q, create: true }];
}
