// Le Offerte e la dispensa, la parte pura: la variante collegata a un prodotto del preset
// (per nome, come la collega «Metti in dispensa»), la sua voce e quanto ce n'è, a parole.

import { productKey } from '@rc/dc/model';

import { type DispensaGroup, type DispensaProduct, groupSummary, type Level } from './stock.ts';
import type { Link } from './stockIn.ts';

type PantryGroup = Pick<
  DispensaGroup,
  'id' | 'tracking' | 'level' | 'lowBelow' | 'fullFrom' | 'countUnit'
>;
type PantryProduct = Pick<
  DispensaProduct,
  'id' | 'groupId' | 'currentStock' | 'packageQty' | 'unit'
>;

/** Le voci, le loro varianti e i collegamenti dai prodotti dei preset. */
export interface Pantry<
  G extends PantryGroup = PantryGroup,
  P extends PantryProduct = PantryProduct,
> {
  groups: readonly G[];
  products: readonly P[];
  links: readonly Link[];
}

/** Una voce con le sue varianti. */
export interface Linked<
  G extends PantryGroup = PantryGroup,
  P extends PantryProduct = PantryProduct,
> {
  group: G;
  variants: P[];
}

/** La variante collegata al prodotto del preset con questo nome, se c'è ancora. */
export function linkedProduct<P extends PantryProduct>(
  pantry: Pick<Pantry<PantryGroup, P>, 'products' | 'links'>,
  name: string,
): P | undefined {
  const key = productKey(name);
  const link = pantry.links.find((l) => l.productKey === key);
  return link && pantry.products.find((p) => p.id === link.productId);
}

/** La voce della variante collegata, con le sue varianti: la collegata per prima. */
export function linkedGroup<G extends PantryGroup, P extends PantryProduct>(
  pantry: Pantry<G, P>,
  name: string,
): Linked<G, P> | undefined {
  const linked = linkedProduct(pantry, name);
  const group = linked && pantry.groups.find((g) => g.id === linked.groupId);
  if (!linked || !group) return undefined;
  const others = pantry.products.filter((p) => p.groupId === group.id && p !== linked);
  return { group, variants: [linked, ...others] };
}

/** Ti serve: la voce collegata è terminata o ne resta poco. */
export const linkedNeeded = (linked: Linked): boolean =>
  groupSummary(linked.group, linked.variants).needed;

/** Il livello della voce collegata se ti serve (Terminato, Poco), se no null. */
export const neededLevel = (linked: Linked): Level | null => {
  const { needed, level } = groupSummary(linked.group, linked.variants);
  return needed ? (level ?? 0) : null;
};

/** «In dispensa: 3 pezzi», «In dispensa: tanto»; con più marche «… (3 marche)». */
export function pantryText(linked: Linked): string {
  const more = linked.variants.length > 1 ? ` (${linked.variants.length} marche)` : '';
  return `In dispensa: ${groupSummary(linked.group, linked.variants).text}${more}`;
}
