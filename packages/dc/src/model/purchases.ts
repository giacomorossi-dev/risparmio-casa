// Gli acquisti: chiudere la lista di un'insegna, le chiusure d'obbligo dei
// volantini scaduti, le spese per giorno e insegna e il confronto dei prezzi.
// Logica pura: la usano il browser (la finestra di chiusura) e l'API.

import { parseDay } from './format.ts';
import { isExpired, itemKey, type ShoppingItem } from './shopping.ts';

/** Un acquisto: tutto quello che si sapeva della voce, più quanto e a che prezzo. */
export interface Purchase {
  id: string;
  /** Il giorno della spesa, YYYY-MM-DD. */
  day: string;
  retailerSlug: string | null;
  /** L'insegna: il `flyerName` della voce. */
  retailerName: string;
  flyerTitle: string | null;
  flyerUrl: string;
  flyerImage: string | null;
  page: number | null;
  /** Il nome del prodotto come l'ha letto il modello. */
  productName: string;
  productImage: string | null;
  /** La regola che l'ha trovato. */
  query: string | null;
  /** Il prezzo del volantino. */
  flyerPrice: number | null;
  /** Il prezzo pagato, a pezzo. */
  paidPrice: number;
  /** Anche decimale, per i prodotti a peso. */
  quantity: number;
  /** La fine del volantino. */
  validUntil: string | null;
  /** Quando è stato registrato (ISO), dal server. */
  recordedAt: string;
}

export type NewPurchase = Omit<Purchase, 'recordedAt'>;

export type PurchasePatch = { day?: string; paidPrice?: number; quantity?: number };

/** Una riga della finestra di chiusura: la voce (per chiave), se è stata presa, quanto e a che prezzo. */
export interface CloseLine {
  key: string;
  taken: boolean;
  quantity: number;
  paidPrice: number;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Il giorno locale, YYYY-MM-DD: lo stesso con cui `isExpired` decide cosa è scaduto. */
export const localDay = (now: Date): string =>
  `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

const purchaseOf = (item: ShoppingItem, line: CloseLine, day: string, id: string): NewPurchase => ({
  id,
  day,
  retailerSlug: item.retailerSlug ?? null,
  retailerName: item.flyerName,
  flyerTitle: item.flyerTitle ?? null,
  flyerUrl: item.flyerUrl,
  flyerImage: item.flyerImage ?? null,
  page: item.page ?? null,
  productName: item.productName,
  productImage: item.productImage,
  query: item.query ?? null,
  flyerPrice: item.price,
  paidPrice: line.paidPrice,
  quantity: line.quantity,
  validUntil: item.validUntil,
});

/**
 * Chiude la lista di un'insegna. Le voci prese diventano acquisti ed escono
 * dalla lista; quelle non prese restano se il volantino è ancora valido,
 * altrimenti si scartano (non si salvano). Le voci delle altre insegne, e
 * quelle che la finestra non aveva, non si toccano. `day` null (chiusura d'obbligo): ogni acquisto ha la data di fine
 * del suo volantino, o oggi se non ce l'ha.
 */
export function closeShop(
  items: readonly ShoppingItem[],
  shop: string,
  lines: readonly CloseLine[],
  /** `newId` riceve la chiave della voce: lo stesso id per la stessa voce, a ogni tentativo. */
  opts: { day: string | null; now: Date; newId: (key: string) => string },
): { purchases: NewPurchase[]; keep: ShoppingItem[] } {
  const byKey = new Map(lines.map((l) => [l.key, l]));
  const purchases: NewPurchase[] = [];
  const keep: ShoppingItem[] = [];
  for (const item of items) {
    if (item.flyerName !== shop) {
      keep.push(item);
      continue;
    }
    const line = byKey.get(itemKey(item));
    if (!line) {
      // Non era nella finestra (aggiunta dopo, o scaduta mentre era aperta): nessuno
      // l'ha vista, resta; se è scaduta la chiederà la chiusura d'obbligo.
      keep.push(item);
    } else if (line.taken) {
      // La scadenza può avere anche l'ora: il giorno dell'acquisto è solo la data.
      const end = item.validUntil ? parseDay(item.validUntil) : null;
      const day = opts.day ?? localDay(end ?? opts.now);
      purchases.push(purchaseOf(item, line, day, opts.newId(line.key)));
    } else if (!isExpired(item.validUntil, opts.now)) {
      keep.push(item);
    }
  }
  return { purchases, keep };
}

/** Le voci di volantini scaduti, un'insegna alla volta: vanno chiuse prima di continuare. */
export function forcedClosures(
  items: readonly ShoppingItem[],
  now: Date,
): { shop: string; items: ShoppingItem[] }[] {
  const shops = new Map<string, ShoppingItem[]>();
  for (const item of items) {
    if (!isExpired(item.validUntil, now)) continue;
    shops.set(item.flyerName, [...(shops.get(item.flyerName) ?? []), item]);
  }
  return [...shops.entries()]
    .sort(([a], [b]) => a.localeCompare(b, 'it'))
    .map(([shop, list]) => ({ shop, items: list }));
}

/** Una spesa: gli acquisti di un giorno in un'insegna. */
export interface Trip {
  key: string;
  day: string;
  retailerName: string;
  retailerSlug: string | null;
  purchases: Purchase[];
  /** Σ prezzo pagato × quantità, ogni riga arrotondata al centesimo. */
  total: number;
}

const cents = (p: Pick<Purchase, 'paidPrice' | 'quantity'>) =>
  Math.round(p.paidPrice * p.quantity * 100);

/** Gli acquisti raggruppati per giorno e insegna: la spesa più recente prima. */
export function shoppingTrips(purchases: readonly Purchase[]): Trip[] {
  const trips = new Map<string, Purchase[]>();
  for (const p of purchases) {
    const key = `${p.day}|${p.retailerName}`;
    trips.set(key, [...(trips.get(key) ?? []), p]);
  }
  return [...trips.entries()]
    .map(([key, list]) => {
      const sorted = list.toSorted((a, b) => a.recordedAt.localeCompare(b.recordedAt));
      const first = sorted[0] as Purchase;
      return {
        key,
        day: first.day,
        retailerName: first.retailerName,
        retailerSlug: sorted.find((p) => p.retailerSlug)?.retailerSlug ?? null,
        purchases: sorted,
        total: sorted.reduce((sum, p) => sum + cents(p), 0) / 100,
      };
    })
    .sort(
      (a, b) => b.day.localeCompare(a.day) || a.retailerName.localeCompare(b.retailerName, 'it'),
    );
}

/** "+19%", "−10%" o "stesso prezzo": il prezzo dell'offerta rispetto a quello pagato. */
export function priceChange(offer: number, paid: number): string {
  const pct = Math.round(((offer - paid) / paid) * 100);
  if (pct === 0 || !Number.isFinite(pct)) return 'stesso prezzo';
  return pct > 0 ? `+${pct}%` : `−${-pct}%`;
}

/** La quantità più grande di un acquisto: l'API rifiuta di più. */
export const MAX_QUANTITY = 10_000;
/** Il prezzo a pezzo più alto di un acquisto: l'API rifiuta di più. */
export const MAX_PAID_PRICE = 100_000;

/**
 * Un importo scritto a mano ("1,5", "1.5"); null se vuoto, non un numero, zero,
 * negativo o oltre `max`.
 */
export function parseAmount(raw: string, max = Number.POSITIVE_INFINITY): number | null {
  const text = raw.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(text)) return null;
  const value = Number(text);
  return value > 0 && value <= max ? value : null;
}
