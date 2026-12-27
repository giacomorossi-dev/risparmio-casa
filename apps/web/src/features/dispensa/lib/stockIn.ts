// Dalla spesa alla dispensa, la parte pura: per ogni acquisto la voce di partenza (quella
// collegata al prodotto del preset da cui viene, per nome), cosa le succederà e le righe
// da mandare all'API. Le voci a pezzi ricevono i pezzi, quelle a occhio vanno a Tanto.

import type { Schemas } from '@rc/api-client';
import { productKey } from '@rc/dc/model';

/** Un acquisto appena registrato: il nome dell'offerta, il prodotto del preset, quanti. */
export interface Bought {
  name: string;
  query: string;
  quantity: number;
}

/** Dove va un acquisto: in nessuna voce, in una voce, o in una voce nuova col nome del prodotto. */
export type Choice = { kind: 'none' } | { kind: 'product'; id: string } | { kind: 'new' };

export type Link = Schemas['DispensaLink'];
type Item = Schemas['DispensaStockInInput']['items'][number];

interface Target {
  id: string;
  tracking: 'pieces' | 'level';
}

/** Il nome con cui si collega (e si crea) la voce: il prodotto del preset, o l'offerta. */
const keyOf = (b: Bought) => b.query.trim() || b.name.trim();

export function initialChoice(
  b: Bought,
  links: readonly Link[],
  products: readonly Target[],
): Choice {
  const key = productKey(keyOf(b));
  const link = links.find((l) => l.productKey === key);
  return link && products.some((p) => p.id === link.productId)
    ? { kind: 'product', id: link.productId }
    : { kind: 'none' };
}

/** Quanti pezzi accetta l'API per un acquisto. */
const MAX_PIECES = 999;

/** I pezzi di una quantità della lista, che può avere i decimali: interi, da 1 a 999. */
export const piecesOf = (quantity: number): number =>
  Math.min(MAX_PIECES, Math.max(1, Math.round(quantity)));

const piecesText = (n: number) => (n === 1 ? '+1 pezzo' : `+${n} pezzi`);

/** Cosa succede alla voce scelta: «+2 pezzi», «→ Tanto». */
export function effectText(choice: Choice, products: readonly Target[], quantity: number): string {
  if (choice.kind === 'none') return 'resta fuori';
  if (choice.kind === 'new') return `voce nuova, ${piecesText(piecesOf(quantity))}`;
  const product = products.find((p) => p.id === choice.id);
  return product?.tracking === 'level' ? '→ Tanto' : piecesText(piecesOf(quantity));
}

export function stockInItems(rows: readonly { bought: Bought; choice: Choice }[]): Item[] {
  return rows.flatMap(({ bought, choice }): Item[] => {
    if (choice.kind === 'none') return [];
    const key = keyOf(bought);
    const target = choice.kind === 'product' ? { productId: choice.id } : { newName: key };
    return [{ productKey: key, target, quantity: piecesOf(bought.quantity) }];
  });
}
