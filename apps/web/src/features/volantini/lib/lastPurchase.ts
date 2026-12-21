// L'ultima volta che si è comprato un prodotto: per confrontare un'offerta
// con quello che si è pagato.

import type { Purchase } from '@rc/dc/model';
import { isSameProduct } from './sameProduct.ts';

/** L'acquisto più recente (per giorno, poi per registrazione) di un prodotto come questo. */
export function lastPurchaseLike(name: string, purchases: readonly Purchase[]): Purchase | null {
  let last: Purchase | null = null;
  for (const p of purchases) {
    if (!isSameProduct(name, p.productName)) continue;
    if (!last || p.day > last.day || (p.day === last.day && p.recordedAt > last.recordedAt))
      last = p;
  }
  return last;
}
