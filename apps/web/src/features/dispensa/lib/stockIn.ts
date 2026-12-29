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
  name: string;
  tracking: 'pieces' | 'level';
  /** i pezzi di una confezione: un acquisto è una confezione */
  piecesPerPack?: number | undefined;
}

/** Il nome più lungo che l'API accetta per una voce. */
const MAX_NAME = 120;
const hasWord = (s: string) => /[\p{L}\p{N}]/u.test(s);

/**
 * Il nome con cui si collega (e si crea) la voce: il prodotto del preset o, se non ha né
 * lettere né cifre, l'offerta; al più 120 caratteri, come li accetta l'API.
 */
export const newItemName = (b: Bought) => {
  const query = b.query.trim();
  return (hasWord(query) ? query : b.name.trim()).slice(0, MAX_NAME).trim();
};

/** La voce che ha già il nome con cui l'acquisto ne creerebbe una nuova. */
export function namesake<T extends Target>(b: Bought, products: readonly T[]): T | undefined {
  const key = productKey(newItemName(b));
  return products.find((p) => productKey(p.name) === key);
}

/** La voce collegata al prodotto del preset; se non c'è, quella con lo stesso nome. */
export function initialChoice(
  b: Bought,
  links: readonly Link[],
  products: readonly Target[],
): Choice {
  const key = productKey(newItemName(b));
  const link = links.find((l) => l.productKey === key);
  if (link && products.some((p) => p.id === link.productId))
    return { kind: 'product', id: link.productId };
  const same = namesake(b, products);
  return same ? { kind: 'product', id: same.id } : { kind: 'none' };
}

/** Le scelte di voci che non ci sono più (cancellate altrove) tornano a «Non metterlo». */
export function dropGone(
  choices: readonly Choice[],
  products: readonly Pick<Target, 'id'>[],
): { choices: Choice[]; gone: number[] } {
  const gone: number[] = [];
  const kept = choices.map((c, i): Choice => {
    if (c.kind !== 'product' || products.some((p) => p.id === c.id)) return c;
    gone.push(i);
    return { kind: 'none' };
  });
  return { choices: kept, gone };
}

/** Quanti pezzi accetta l'API per un acquisto. */
const MAX_PIECES = 999;

/** I pezzi di una quantità della lista, che può avere i decimali: interi, da 1 a 999. */
export const piecesOf = (quantity: number): number =>
  Math.min(MAX_PIECES, Math.max(1, Math.round(quantity)));

const piecesText = (n: number) => (n === 1 ? '+1 pezzo' : `+${n} pezzi`);

/** Cosa succede alla voce scelta: «+2 pezzi» (2 pacchi da 3: «+6 pezzi»), «→ Tanto». */
export function effectText(choice: Choice, products: readonly Target[], quantity: number): string {
  if (choice.kind === 'none') return 'resta fuori';
  if (choice.kind === 'new') return `prodotto nuovo, ${piecesText(piecesOf(quantity))}`;
  const product = products.find((p) => p.id === choice.id);
  return product?.tracking === 'level'
    ? '→ Tanto'
    : piecesText(piecesOf(quantity) * (product?.piecesPerPack ?? 1));
}

export function stockInItems(rows: readonly { bought: Bought; choice: Choice }[]): Item[] {
  return rows.flatMap(({ bought, choice }): Item[] => {
    if (choice.kind === 'none') return [];
    const key = newItemName(bought);
    const target = choice.kind === 'product' ? { productId: choice.id } : { newName: key };
    return [{ productKey: key, target, quantity: piecesOf(bought.quantity) }];
  });
}
