// I filtri sui risultati della scheda Offerte: nome, insegne, scadenza.
import type { RowData } from '@rc/dc/model';

export interface OfferFilter {
  /** Una parte del nome del prodotto, senza maiuscole né accenti. */
  text: string;
  /** Le insegne nascoste (`flyerName`). */
  hiddenShops: ReadonlySet<string>;
  /** "YYYY-MM-DD": le offerte valide almeno fino a quel giorno; null = tutte. */
  validUntil: string | null;
}

export const NO_OFFER_FILTER: OfferFilter = { text: '', hiddenShops: new Set(), validUntil: null };

const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** Le offerte che passano i filtri; quelle senza scadenza passano sempre la data. */
export function filterOffers(rows: readonly RowData[], f: OfferFilter): RowData[] {
  const text = fold(f.text);
  return rows.filter(
    (r) =>
      (!text || fold(r.productName).includes(text)) &&
      !f.hiddenShops.has(r.flyerName) &&
      (f.validUntil === null || r.validUntil === null || r.validUntil >= f.validUntil),
  );
}

/** Le insegne dei risultati, una volta sola, in ordine alfabetico. */
export const shopsOf = (rows: readonly RowData[]): string[] =>
  [...new Set(rows.map((r) => r.flyerName))].sort((a, b) => a.localeCompare(b, 'it'));

/** Quanti dei negozi dei risultati sono nascosti: uno nascosto che non c'è più non conta. */
export const hiddenAmong = (shops: readonly string[], hidden: ReadonlySet<string>): number =>
  shops.filter((s) => hidden.has(s)).length;

/**
 * Quanti filtri del pannello «Filtri» del telefono sono attivi: preset, negozi, data
 * (il nome si vede sempre nella barra).
 */
export const activeFilterCount = (
  preset: string | null,
  filter: OfferFilter,
  shops: readonly string[],
): number =>
  Number(preset !== null) +
  Number(hiddenAmong(shops, filter.hiddenShops) > 0) +
  Number(filter.validUntil !== null);
