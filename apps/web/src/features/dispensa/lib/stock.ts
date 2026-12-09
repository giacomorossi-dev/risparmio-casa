import type { Schemas } from '@rc/api-client';

export type DispensaProduct = Schemas['DispensaProduct'];
export type DispensaOption = Schemas['DispensaOption'];
export type DispensaMovement = Schemas['DispensaMovement'];
export type DispensaStore = Schemas['DispensaStore'];
export type DispensaTag = Schemas['DispensaTag'];

/**
 * Prezzo per unità di misura del prodotto = prezzo confezione / quantità per
 * confezione. È lo stesso calcolo della colonna "Prezzo Unitario" del CSV e del
 * motore di quale-conviene. `null` se il prezzo manca o la quantità non è valida.
 */
export const unitPrice = (
  option: Pick<DispensaOption, 'packagePrice' | 'packageQty'>,
): number | null => {
  if (option.packagePrice === null || option.packagePrice === undefined) return null;
  if (!option.packageQty || option.packageQty <= 0) return null;
  return option.packagePrice / option.packageQty;
};

/**
 * L'opzione d'acquisto più conveniente (minor €/unità). Le opzioni senza prezzo
 * sono ignorate. `null` se nessuna opzione ha un prezzo confrontabile.
 */
export const cheapestOption = (options: readonly DispensaOption[]): DispensaOption | null => {
  let best: DispensaOption | null = null;
  let bestPrice = Number.POSITIVE_INFINITY;
  for (const opt of options) {
    const price = unitPrice(opt);
    if (price !== null && price < bestPrice) {
      bestPrice = price;
      best = opt;
    }
  }
  return best;
};

/** Scorta corrente da un elenco di movimenti: Σ carichi − Σ scarichi. */
export const stockFromMovements = (movements: readonly DispensaMovement[]): number =>
  movements.reduce((sum, m) => sum + (m.type === 'add' ? m.quantity : -m.quantity), 0);

/** Vero se la scorta è sotto (o pari a) la soglia minima (default 1). */
export const isLowStock = (currentStock: number, threshold = 1): boolean =>
  currentStock <= threshold;
