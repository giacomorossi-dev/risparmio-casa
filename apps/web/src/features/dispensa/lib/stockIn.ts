// Dalla spesa alla dispensa, la parte pura: per ogni acquisto la marca e la confezione di
// partenza (quelle collegate al prodotto del preset da cui viene, per nome), cosa le
// succederà e le righe da mandare all'API. Le marche dei prodotti a pezzi ricevono i pezzi
// della confezione comprata, i prodotti a occhio vanno a Tanto.

import type { Schemas } from '@rc/api-client';
import { productKey } from '@rc/dc/model';

import { type DispensaProduct, packName, productLabel } from './stock.ts';

/** Un acquisto appena registrato: il nome dell'offerta, il prodotto del preset, quanti. */
export interface Bought {
  name: string;
  query: string;
  quantity: number;
}

/**
 * Dove va un acquisto: da nessuna parte, in una marca (con la confezione comprata; null = un
 * pezzo, o un prodotto a occhio), o in un prodotto nuovo col nome del prodotto del preset.
 */
export type Choice =
  | { kind: 'none' }
  | { kind: 'product'; id: string; packId: string | null }
  | { kind: 'new' };

export type Link = Schemas['DispensaLink'];
type Item = Schemas['DispensaStockInInput']['items'][number];

interface Target {
  id: string;
  name: string;
  tracking: 'pieces' | 'level';
  /** le confezioni della marca: un acquisto è una confezione */
  packs?: readonly Pick<DispensaProduct['packs'][number], 'id' | 'pieces'>[] | undefined;
}

/** La confezione di partenza di una marca: la prima (la più piccola); a occhio nessuna. */
const firstPack = (p: Target): string | null =>
  p.tracking === 'level' ? null : (p.packs?.[0]?.id ?? null);

/** La marca con quella confezione, se ce l'ha ancora; se no la sua prima. */
const productChoice = (p: Target, packId: string | null): Choice => ({
  kind: 'product',
  id: p.id,
  packId:
    p.tracking === 'pieces' && packId && p.packs?.some((k) => k.id === packId)
      ? packId
      : firstPack(p),
});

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
  const linked = link && products.find((p) => p.id === link.productId);
  if (linked) return productChoice(linked, link.packId);
  const same = namesake(b, products);
  return same ? productChoice(same, null) : { kind: 'none' };
}

/**
 * Le scelte di marche che non ci sono più (cancellate altrove) tornano a «Non metterlo»; una
 * confezione tolta torna alla prima della marca.
 */
export function dropGone(
  choices: readonly Choice[],
  products: readonly Target[],
): { choices: Choice[]; gone: number[] } {
  const gone: number[] = [];
  const kept = choices.map((c, i): Choice => {
    if (c.kind !== 'product') return c;
    const product = products.find((p) => p.id === c.id);
    if (product) return productChoice(product, c.packId);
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

/** Cosa succede alla marca scelta: «+2 pezzi» (2 pacchi da 6: «+12 pezzi»), «→ Tanto». */
export function effectText(choice: Choice, products: readonly Target[], quantity: number): string {
  if (choice.kind === 'none') return 'resta fuori';
  if (choice.kind === 'new') return `prodotto nuovo, ${piecesText(piecesOf(quantity))}`;
  const product = products.find((p) => p.id === choice.id);
  if (product?.tracking === 'level') return '→ Tanto';
  const pack = product?.packs?.find((k) => k.id === choice.packId);
  return piecesText(piecesOf(quantity) * (pack?.pieces ?? 1));
}

type Option = Target &
  Pick<DispensaProduct, 'brand' | 'variantName' | 'packageQty' | 'unit'> & {
    packs: DispensaProduct['packs'];
  };

/**
 * Le voci del menu: una per confezione delle marche a pezzi («Levissima Acqua · 1 Litro ·
 * Pacco da 6»; la sola singola non lo dice), una per marca a occhio. Le marche in ordine di
 * nome, le confezioni di una marca come le dà l'API (dalla più piccola): «Singola» prima di
 * «Pacco da 6», «Pacco da 6» prima di «Pacco da 12».
 */
export function stockInOptions(products: readonly Option[]): { value: string; label: string }[] {
  return products
    .map((p) => ({ p, label: productLabel(p) }))
    .sort((a, b) => a.label.localeCompare(b.label, 'it'))
    .flatMap(({ p, label }) => {
      if (p.tracking === 'level' || p.packs.length === 0)
        return [{ value: choiceValue({ kind: 'product', id: p.id, packId: null }), label }];
      const named = p.packs.length > 1 || (p.packs[0]?.pieces ?? 1) > 1;
      return p.packs.map((pack) => ({
        value: choiceValue({ kind: 'product', id: p.id, packId: pack.id }),
        label: named ? `${label} · ${packName(pack)}` : label,
      }));
    });
}

const NONE = 'none';
const NEW = 'new';

/** La scelta come valore del menu: «none», «new», l'id della marca o «marca/confezione». */
export const choiceValue = (c: Choice): string =>
  c.kind === 'product' ? (c.packId ? `${c.id}/${c.packId}` : c.id) : c.kind === 'new' ? NEW : NONE;

export function choiceOf(value: string): Choice {
  if (value === NONE) return { kind: 'none' };
  if (value === NEW) return { kind: 'new' };
  const [id = '', packId] = value.split('/');
  return { kind: 'product', id, packId: packId ?? null };
}

export function stockInItems(rows: readonly { bought: Bought; choice: Choice }[]): Item[] {
  return rows.flatMap(({ bought, choice }): Item[] => {
    if (choice.kind === 'none') return [];
    const key = newItemName(bought);
    const target =
      choice.kind === 'product'
        ? { productId: choice.id, ...(choice.packId ? { packId: choice.packId } : {}) }
        : { newName: key };
    return [{ productKey: key, target, quantity: piecesOf(bought.quantity) }];
  });
}
