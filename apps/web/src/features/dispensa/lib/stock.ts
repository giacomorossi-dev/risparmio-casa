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

// ─── A pezzi o a occhio ──────────────────────────────────────────────────────

/** I livelli di una voce a occhio, da 0 a 3. */
export const LEVELS = ['Finito', 'Poco', 'Medio', 'Tanto'] as const;
export type Level = 0 | 1 | 2 | 3;

export type Tracked = Pick<
  DispensaProduct,
  'tracking' | 'level' | 'levelCheckedAt' | 'currentStock'
>;

/**
 * Quanto ne resta, sulla scala delle voci a occhio: a pezzi 0 è finito, 1 è poco,
 * di più basta (null). A occhio il livello scelto, null finché non lo si sceglie.
 */
export function stockLevel(p: Tracked): Level | null {
  if (p.tracking === 'level')
    return p.level === null ? null : (Math.min(3, Math.max(0, p.level)) as Level);
  if (p.currentStock <= 0) return 0;
  return p.currentStock === 1 ? 1 : null;
}

/** Ti serve: è finito o ne resta poco. */
export const needsBuying = (p: Tracked): boolean => {
  const level = stockLevel(p);
  return level !== null && level <= 1;
};

/** Dopo quanti giorni una voce a occhio va ricontrollata. */
export const CHECK_AFTER_DAYS = 21;

/** Da controllare: una voce a occhio mai controllata o non controllata da più di 3 settimane. */
export function needsCheck(p: Tracked, now: Date): boolean {
  if (p.tracking !== 'level') return false;
  if (p.levelCheckedAt === null) return true;
  return now.getTime() - Date.parse(p.levelCheckedAt) > CHECK_AFTER_DAYS * 24 * 60 * 60 * 1000;
}

/** La scorta in parole: «3 pezzi», «tanto». */
export function stockText(p: Tracked): string {
  if (p.tracking === 'level') {
    const level = stockLevel(p);
    return level === null ? 'livello da scegliere' : LEVELS[level].toLowerCase();
  }
  const n = Math.max(0, p.currentStock);
  return n === 1 ? '1 pezzo' : `${n} pezzi`;
}
