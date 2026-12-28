import type { Schemas } from '@rc/api-client';
import { productKey } from '@rc/dc/model';

export type DispensaProduct = Schemas['DispensaProduct'];
export type DispensaMovement = Schemas['DispensaMovement'];
export type DispensaStore = Schemas['DispensaStore'];
export type DispensaSection = Schemas['DispensaSection'];

/**
 * Prezzo per unità di misura = prezzo confezione / quantità per confezione. È lo
 * stesso calcolo della colonna "Prezzo Unitario" del foglio e di «Quale conviene?»
 * in Utilità. `null` se il prezzo manca o la quantità non è valida.
 */
export const unitPrice = (
  p: Pick<DispensaProduct, 'packagePrice' | 'packageQty'>,
): number | null => {
  if (p.packagePrice === null) return null;
  if (!p.packageQty || p.packageQty <= 0) return null;
  return p.packagePrice / p.packageQty;
};

// ─── Come si chiama un prodotto ──────────────────────────────────────────────

/** «Svelto Detergente piatti»: marca e nome, come si dice al negozio. */
export const productTitle = (p: Pick<DispensaProduct, 'brand' | 'name'>): string =>
  p.brand ? `${p.brand} ${p.name}` : p.name;

const quantity = (n: number) => n.toLocaleString('it-IT', { maximumFractionDigits: 4 });

/** La confezione: «3 Litro», «0,94 Litro»; solo quello che c'è, o niente. */
export const sizeText = (p: Pick<DispensaProduct, 'packageQty' | 'unit'>): string =>
  [p.packageQty === null ? null : quantity(p.packageQty), p.unit].filter(Boolean).join(' ');

/** Nei menu, dove i nomi si ripetono: «Svelto Detergente piatti · 3 Litro». */
export const productLabel = (
  p: Pick<DispensaProduct, 'brand' | 'name' | 'packageQty' | 'unit'>,
): string => [productTitle(p), sizeText(p)].filter(Boolean).join(' · ');

// ─── Prezzi ──────────────────────────────────────────────────────────────────

/** «2,97 €»; sotto i 10 centesimi tre decimali («0,041 €»), se no sembrano tutti uguali. */
const euroDigits = (n: number) => (n > 0 && n < 0.1 ? 3 : 2);

export const euro = (n: number): string => {
  const digits = euroDigits(n);
  return `${n.toLocaleString('it-IT', { minimumFractionDigits: digits, maximumFractionDigits: digits })} €`;
};

/** Il prezzo arrotondato come lo scrive `euro`, per confrontare quello che si legge. */
const shownPrice = (n: number) => {
  const scale = 10 ** euroDigits(n);
  return Math.round(n * scale) / scale;
};

/** «0,99 €/Litro»; null se manca l'unità o non c'è un prezzo unitario. */
export const unitPriceText = (
  p: Pick<DispensaProduct, 'packagePrice' | 'packageQty' | 'unit'>,
): string | null => {
  const price = unitPrice(p);
  return price === null || !p.unit ? null : `${euro(price)}/${p.unit}`;
};

/**
 * I più convenienti: in ogni gruppo di almeno due prodotti con un prezzo unitario, lo
 * stesso nome e la stessa unità (senza maiuscole né accenti), quello che costa meno (a pari
 * prezzo, come si legge, tutti quelli; nessuno se costano tutti uguale).
 */
export function cheapestIds(products: readonly DispensaProduct[]): Set<string> {
  const groups = new Map<string, { id: string; price: number }[]>();
  for (const p of products) {
    const price = unitPrice(p);
    if (price === null || !p.unit) continue;
    const key = `${productKey(p.name)}|${productKey(p.unit)}`;
    groups.set(key, [...(groups.get(key) ?? []), { id: p.id, price }]);
  }
  const ids = new Set<string>();
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    // A pari prezzo, come si legge, li segna tutti; se sono tutti uguali, nessuno.
    const shown = group.map((g) => ({ id: g.id, price: shownPrice(g.price) }));
    const low = Math.min(...shown.map((g) => g.price));
    const best = shown.filter((g) => g.price === low);
    if (best.length < shown.length) for (const g of best) ids.add(g.id);
  }
  return ids;
}

// ─── Le sezioni ──────────────────────────────────────────────────────────────

export interface SectionGroup {
  /** l'id della sezione, o `none` per i prodotti senza */
  key: string;
  title: string;
  products: DispensaProduct[];
}

const collator = new Intl.Collator('it', { sensitivity: 'base', numeric: true });
const CHOICE_ORDER = { quality: 0, saving: 1 } as const;
const choiceRank = (p: DispensaProduct) => (p.choice ? CHOICE_ORDER[p.choice] : 2);

/** Come nel foglio: per nome, poi ⭐ prima di 💸 prima di nessuna, poi marca, poi quantità. */
const byRow = (a: DispensaProduct, b: DispensaProduct) =>
  collator.compare(a.name, b.name) ||
  choiceRank(a) - choiceRank(b) ||
  collator.compare(a.brand ?? '', b.brand ?? '') ||
  (a.packageQty ?? 0) - (b.packageQty ?? 0);

/**
 * I prodotti divisi per sezione, in ordine alfabetico; le sezioni vuote ci sono (sono
 * dell'utente). «Senza sezione» in fondo, solo se ha prodotti: anche quelli la cui
 * sezione non c'è più.
 */
export function sectionGroups(
  products: readonly DispensaProduct[],
  sections: readonly DispensaSection[],
): SectionGroup[] {
  const known = new Set(sections.map((s) => s.id));
  const groups: SectionGroup[] = [...sections]
    .sort((a, b) => collator.compare(a.name, b.name))
    .map((s) => ({
      key: s.id,
      title: s.name,
      products: products.filter((p) => p.sectionId === s.id).sort(byRow),
    }));
  const loose = products.filter((p) => !p.sectionId || !known.has(p.sectionId)).sort(byRow);
  if (loose.length > 0) groups.push({ key: 'none', title: 'Senza sezione', products: loose });
  return groups;
}

/** Scorta corrente da un elenco di movimenti: Σ carichi − Σ scarichi. */
export const stockFromMovements = (movements: readonly DispensaMovement[]): number =>
  movements.reduce((sum, m) => sum + (m.type === 'add' ? m.quantity : -m.quantity), 0);

// ─── A pezzi o a occhio ──────────────────────────────────────────────────────

/** I livelli di una voce a occhio, da 0 a 3. */
export const LEVELS = ['Finito', 'Poco', 'Medio', 'Tanto'] as const;
export type Level = 0 | 1 | 2 | 3;

/** Il livello sulla scala 0–3, anche se arriva fuori (il DB lo tiene già lì). */
export const levelOf = (level: number | null): Level | null =>
  level === null ? null : (Math.min(3, Math.max(0, Math.round(level))) as Level);

export type Tracked = Pick<
  DispensaProduct,
  'tracking' | 'level' | 'levelCheckedAt' | 'currentStock'
>;

/**
 * Quanto ne resta, sulla scala delle voci a occhio: a pezzi 0 è finito, 1 è poco,
 * di più basta (null). A occhio il livello scelto, null finché non lo si sceglie.
 */
export function stockLevel(p: Tracked): Level | null {
  if (p.tracking === 'level') return levelOf(p.level);
  if (p.currentStock <= 0) return 0;
  return p.currentStock === 1 ? 1 : null;
}

/** Ti serve: è finito o ne resta poco. */
export const needsBuying = (p: Tracked): boolean => {
  const level = stockLevel(p);
  return level !== null && level <= 1;
};

/** Quello che serve per riconoscere le alternative di un prodotto. */
export type Alternative = Tracked & Pick<DispensaProduct, 'id' | 'name' | 'sectionId'>;

const alternativeKey = (p: Alternative) => `${p.sectionId ?? ''}|${productKey(p.name)}`;

/**
 * Le alternative di un prodotto, lui compreso: stesso nome (senza maiuscole né accenti) nella
 * stessa sezione. Svelto e Dexal «Detergente piatti» in Cucina sono la stessa cosa da comprare.
 */
export function alternativesOf<P extends Alternative>(p: P, products: readonly P[]): P[] {
  const key = alternativeKey(p);
  return products.filter((x) => alternativeKey(x) === key);
}

/**
 * Ti serve, guardando anche le alternative: finite o quasi tutte, e messe insieme meno di 2
 * pezzi. Dexal a 0 non serve se lo Svelto ne ha 6; due alternative a un pezzo fanno 2 pezzi.
 */
export function needsBuyingAll(group: readonly Tracked[]): boolean {
  if (group.length === 0 || !group.every(needsBuying)) return false;
  const pieces = group
    .filter((p) => p.tracking === 'pieces')
    .reduce((n, p) => n + Math.max(0, p.currentStock), 0);
  return pieces <= 1;
}

/** I prodotti che ti servono: per ogni gruppo di alternative, tutti o nessuno. */
export function neededIds(products: readonly Alternative[]): Set<string> {
  const groups = new Map<string, Alternative[]>();
  for (const p of products) {
    const key = alternativeKey(p);
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  const ids = new Set<string>();
  for (const group of groups.values()) {
    if (needsBuyingAll(group)) for (const p of group) ids.add(p.id);
  }
  return ids;
}

/** Dopo quanti giorni una voce a occhio va ricontrollata. */
export const CHECK_AFTER_DAYS = 21;

/** Da controllare: una voce a occhio mai controllata o non controllata da più di 3 settimane. */
export function needsCheck(p: Tracked, now: Date): boolean {
  if (p.tracking !== 'level') return false;
  if (p.levelCheckedAt === null) return true;
  return now.getTime() - Date.parse(p.levelCheckedAt) > CHECK_AFTER_DAYS * 24 * 60 * 60 * 1000;
}

/** La scorta in parole: «3 pezzi», «tanto». */
/**
 * Quanto ce n'è in un gruppo di alternative, a parole: i pezzi sommati, il livello più alto,
 * o tutti e due («1 pezzo e poco»).
 */
export function groupStockText(group: readonly Tracked[]): string {
  if (group.length === 1 && group[0]) return stockText(group[0]);
  const counted = group.filter((p) => p.tracking === 'pieces');
  const levels = group
    .filter((p) => p.tracking === 'level')
    .map(stockLevel)
    .filter((l): l is Level => l !== null);
  const parts: string[] = [];
  if (counted.length > 0) {
    const n = counted.reduce((sum, p) => sum + Math.max(0, p.currentStock), 0);
    parts.push(n === 1 ? '1 pezzo' : `${n} pezzi`);
  }
  if (levels.length > 0) parts.push(LEVELS[Math.max(...levels) as Level].toLowerCase());
  return parts.join(' e ') || 'livello da scegliere';
}

export function stockText(p: Tracked): string {
  if (p.tracking === 'level') {
    const level = stockLevel(p);
    return level === null ? 'livello da scegliere' : LEVELS[level].toLowerCase();
  }
  const n = Math.max(0, p.currentStock);
  return n === 1 ? '1 pezzo' : `${n} pezzi`;
}
