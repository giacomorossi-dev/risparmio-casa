import type { Retailer } from '@rc/dc/model';

/** For a logo that doesn't load: "Conad City" → "CC". */
export const retailerInitials = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

/** The retailers of these slugs that are in the local list, in order. */
export const knownRetailers = (
  slugs: readonly string[],
  bySlug: ReadonlyMap<string, Retailer>,
): Retailer[] => slugs.flatMap((s) => bySlug.get(s) ?? []);

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();

/** 0 = il nome esatto, 1 = comincia così, 2 = una parola comincia così, 3 = lo contiene. */
const rank = (name: string, q: string): number => {
  if (name === q) return 0;
  if (name.startsWith(q)) return 1;
  if (name.split(/\s+/).some((w) => w.startsWith(q))) return 2;
  return 3;
};

/**
 * I negozi il cui nome contiene la ricerca, senza accenti né maiuscole: prima il
 * nome esatto, poi quelli che cominciano così, poi una parola che comincia così,
 * poi gli altri; a pari merito nell'ordine dell'elenco. Così «conad» e Invio
 * aggiungono Conad, non «Pet Store Conad».
 */
export const findRetailers = <R extends { name: string }>(
  retailers: readonly R[],
  query: string,
): R[] => {
  const q = fold(query);
  return retailers
    .flatMap((r) => {
      const name = fold(r.name);
      return name.includes(q) ? [{ r, rank: rank(name, q) }] : [];
    })
    .sort((a, b) => a.rank - b.rank)
    .map(({ r }) => r);
};

/**
 * Le catene della spesa più diffuse in Italia, da proporre prima di cercare (in
 * ordine alfabetico in cima sarebbero A&O, Agorà…). Slug dell'elenco di dc.
 */
export const POPULAR_RETAILERS: readonly string[] = [
  'conad',
  'coop',
  'esselunga',
  'lidl',
  'eurospin',
  'carrefour-market',
  'despar',
  'pam',
  'md',
  'aldi',
  'penny',
  'famila',
  'bennet',
  'crai',
  'tigre',
  'todis',
];

/** Le catene più diffuse che sono tra questi negozi, nell'ordine di POPULAR_RETAILERS. */
export const popularRetailers = <R extends { slug: string }>(retailers: readonly R[]): R[] => {
  const bySlug = new Map(retailers.map((r) => [r.slug, r]));
  return POPULAR_RETAILERS.flatMap((s) => bySlug.get(s) ?? []);
};
