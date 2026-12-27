// Le Offerte e la dispensa, la parte pura: la voce collegata a un prodotto del preset
// (per nome, come la collega «Metti in dispensa») e quanto ce n'è, a parole.

import { productKey } from '@rc/dc/model';

import { stockText, type Tracked } from './stock.ts';
import type { Link } from './stockIn.ts';

/** Le voci della dispensa e i collegamenti dai prodotti dei preset. */
export interface Pantry<P extends Tracked & { id: string } = Tracked & { id: string }> {
  products: readonly P[];
  links: readonly Link[];
}

/** La voce collegata al prodotto del preset con questo nome, se c'è ancora. */
export function linkedProduct<P extends Tracked & { id: string }>(
  pantry: Pantry<P>,
  name: string,
): P | undefined {
  const key = productKey(name);
  const link = pantry.links.find((l) => l.productKey === key);
  return link && pantry.products.find((p) => p.id === link.productId);
}

/** «In dispensa: 3 pezzi», «In dispensa: tanto». */
export const pantryText = (p: Tracked): string => `In dispensa: ${stockText(p)}`;
