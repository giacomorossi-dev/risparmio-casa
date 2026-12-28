// Le Offerte e la dispensa, la parte pura: la voce collegata a un prodotto del preset
// (per nome, come la collega «Metti in dispensa») e quanto ce n'è, a parole.

import { productKey } from '@rc/dc/model';

import { type Alternative, alternativesOf, groupStockText, type Tracked } from './stock.ts';
import type { Link } from './stockIn.ts';

/** Le voci della dispensa e i collegamenti dai prodotti dei preset. */
export interface Pantry<P extends Alternative = Alternative> {
  products: readonly P[];
  links: readonly Link[];
}

/** La voce collegata al prodotto del preset con questo nome, se c'è ancora. */
export function linkedProduct<P extends Alternative>(
  pantry: Pantry<P>,
  name: string,
): P | undefined {
  const key = productKey(name);
  const link = pantry.links.find((l) => l.productKey === key);
  return link && pantry.products.find((p) => p.id === link.productId);
}

/** La voce collegata e le sue alternative (stesso nome, stessa sezione), lei per prima. */
export function linkedGroup<P extends Alternative>(
  pantry: Pantry<P>,
  name: string,
): P[] | undefined {
  const linked = linkedProduct(pantry, name);
  if (!linked) return undefined;
  return [linked, ...alternativesOf(linked, pantry.products).filter((p) => p !== linked)];
}

/** «In dispensa: 3 pezzi», «In dispensa: tanto»; con le alternative «6 pezzi (2 prodotti)». */
export function pantryText(group: readonly Tracked[]): string {
  const more = group.length > 1 ? ` (${group.length} prodotti)` : '';
  return `In dispensa: ${groupStockText(group)}${more}`;
}
