// L'ultima volta che si è comprato un prodotto: per confrontare un'offerta
// con quello che si è pagato.

import type { Purchase } from '@rc/dc/model';
import { isSameProduct, numbersOf } from './sameProduct.ts';

interface Index {
  /** Gli acquisti divisi per numeri del nome: solo lì può esserci lo stesso prodotto. */
  byNumbers: Map<string, Purchase[]>;
  /** Le risposte già date per questo elenco. */
  found: Map<string, Purchase | null>;
}

// Un indice per elenco di acquisti: la pagina si aggiorna spesso con lo stesso elenco.
const indexes = new WeakMap<readonly Purchase[], Index>();

function indexOf(purchases: readonly Purchase[]): Index {
  const cached = indexes.get(purchases);
  if (cached) return cached;
  const byNumbers = new Map<string, Purchase[]>();
  for (const p of purchases) {
    const key = numbersOf(p.productName);
    const same = byNumbers.get(key);
    if (same) same.push(p);
    else byNumbers.set(key, [p]);
  }
  const index = { byNumbers, found: new Map<string, Purchase | null>() };
  indexes.set(purchases, index);
  return index;
}

/** L'acquisto più recente (per giorno, poi per registrazione) di un prodotto come questo. */
export function lastPurchaseLike(name: string, purchases: readonly Purchase[]): Purchase | null {
  const index = indexOf(purchases);
  const known = index.found.get(name);
  if (known !== undefined) return known;
  let last: Purchase | null = null;
  for (const p of index.byNumbers.get(numbersOf(name)) ?? []) {
    if (!isSameProduct(name, p.productName)) continue;
    if (!last || p.day > last.day || (p.day === last.day && p.recordedAt > last.recordedAt))
      last = p;
  }
  index.found.set(name, last);
  return last;
}
