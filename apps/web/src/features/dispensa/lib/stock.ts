import type { Schemas } from '@rc/api-client';
import { productKey } from '@rc/dc/model';

import { measureOf } from '../../../lib/calc/shopping.ts';

export type DispensaGroup = Schemas['DispensaGroup'];
export type DispensaProduct = Schemas['DispensaProduct'];
export type DispensaPack = Schemas['DispensaPack'];
export type DispensaMovement = Schemas['DispensaMovement'];
export type DispensaStore = Schemas['DispensaStore'];
export type DispensaSection = Schemas['DispensaSection'];

type PackLike = Pick<DispensaPack, 'pieces' | 'price'>;

/**
 * Prezzo per unità di misura = prezzo della confezione / (quantità di un pezzo × pezzi). È
 * lo stesso calcolo della colonna "Prezzo Unitario" del foglio e di «Quale conviene?» in
 * Utilità. `null` se il prezzo manca o la quantità non è valida.
 */
export const unitPrice = (
  p: Pick<DispensaProduct, 'packageQty'>,
  pack: PackLike,
): number | null => {
  if (pack.price === null) return null;
  if (!p.packageQty || p.packageQty <= 0) return null;
  return pack.price / (p.packageQty * pack.pieces);
};

/** Il nome di una confezione: «Singola», «Pacco da 6». */
export const packName = (pack: Pick<DispensaPack, 'pieces'>): string =>
  pack.pieces === 1 ? 'Singola' : `Pacco da ${pack.pieces}`;

// ─── Come si chiama un prodotto ──────────────────────────────────────────────

/** Il nome che la distingue (`variantName`), dove serve: qui facoltativo. */
type Named = Pick<DispensaProduct, 'brand'> & { variantName?: string | null | undefined };

/** «Svelto Maxipacco»: la marca e il suo nome, quello che c'è (o niente). */
export const brandText = (p: Named): string => [p.brand, p.variantName].filter(Boolean).join(' ');

/** «Svelto Maxipacco Detergente piatti»: marca, nome e prodotto, come si dice al negozio. */
export const productTitle = (p: Named & Pick<DispensaProduct, 'name'>): string =>
  [brandText(p), p.name].filter(Boolean).join(' ');

const quantity = (n: number) => n.toLocaleString('it-IT', { maximumFractionDigits: 4 });

/** Un pezzo: «1 Litro», «0,94 Litro»; solo quello che c'è, o niente. */
export const sizeText = (p: Pick<DispensaProduct, 'packageQty' | 'unit'>): string =>
  [p.packageQty === null ? null : quantity(p.packageQty), p.unit].filter(Boolean).join(' ');

/** Nei menu, dove i nomi si ripetono: «Svelto Detergente piatti · 3 Litro». */
export const productLabel = (
  p: Named & Pick<DispensaProduct, 'name' | 'packageQty' | 'unit'>,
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
  p: Pick<DispensaProduct, 'packageQty' | 'unit'>,
  pack: PackLike,
): string | null => {
  const price = unitPrice(p, pack);
  return price === null || !p.unit ? null : `${euro(price)}/${p.unit}`;
};

/**
 * In una confezione di più pezzi, quanto costa un pezzo: «0,35 € al pezzo». Niente se un
 * pezzo è proprio un'unità (1 Litro): lo dice già il prezzo per unità.
 */
export const piecePriceText = (
  p: Pick<DispensaProduct, 'packageQty'>,
  pack: PackLike,
): string | null =>
  pack.price === null || pack.pieces <= 1 || p.packageQty === 1
    ? null
    : `${euro(pack.price / pack.pieces)} al pezzo`;

/** Nei menu: «Pacco da 6 · 2,10 €», quello che c'è. */
export const packLabel = (pack: PackLike): string =>
  [packName(pack), pack.price === null ? null : euro(pack.price)].filter(Boolean).join(' · ');

/** Dopo il prezzo di una confezione: «0,35 € al pezzo», «0,35 €/Litro». */
export const packDetails = (
  p: Pick<DispensaProduct, 'packageQty' | 'unit'>,
  pack: PackLike,
): string[] => [piecePriceText(p, pack), unitPriceText(p, pack)].filter((t): t is string => !!t);

/**
 * Le confezioni più convenienti: tra almeno due confezioni (di tutte le marche dello stesso
 * prodotto) con un prezzo unitario e la stessa unità (senza maiuscole né accenti), quella
 * che costa meno (a pari prezzo, come si legge, tutte quelle; nessuna se costano tutte
 * uguale). Gli id sono delle confezioni.
 */
export function cheapestPackIds(products: readonly DispensaProduct[]): Set<string> {
  // I prezzi per unità delle confezioni, per prodotto e unità.
  const groups = new Map<string, { id: string; price: number }[]>();
  for (const p of products) {
    if (!p.unit) continue;
    const key = `${p.groupId}|${productKey(p.unit)}`;
    const prices = p.packs.flatMap((pack) => {
      const price = unitPrice(p, pack);
      return price === null ? [] : [{ id: pack.id, price }];
    });
    groups.set(key, [...(groups.get(key) ?? []), ...prices]);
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

/** Una voce con le sue varianti, in ordine. */
export interface GroupRow {
  group: DispensaGroup;
  variants: DispensaProduct[];
}

export interface GroupSection {
  /** l'id della categoria, o `none` per i prodotti senza */
  key: string;
  title: string;
  /** la categoria (icona, colore), null per «Senza categoria» */
  section: DispensaSection | null;
  rows: GroupRow[];
}

const collator = new Intl.Collator('it', { sensitivity: 'base', numeric: true });
const CHOICE_ORDER = { quality: 0, saving: 1 } as const;
const choiceRank = (p: DispensaProduct) => (p.choice ? CHOICE_ORDER[p.choice] : 2);

/** Come nel foglio: ⭐ prima di 💸 prima di nessuna, poi marca, poi quantità. */
const byVariant = (a: DispensaProduct, b: DispensaProduct) =>
  choiceRank(a) - choiceRank(b) ||
  collator.compare(a.brand ?? '', b.brand ?? '') ||
  collator.compare(a.variantName ?? '', b.variantName ?? '') ||
  (a.packageQty ?? 0) - (b.packageQty ?? 0);

const byName = (a: DispensaGroup, b: DispensaGroup) => collator.compare(a.name, b.name);

/** Per cercare: senza maiuscole, accenti e spazi ai lati. */
const fold = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim();

/** La ricerca della pagina: nel nome del prodotto o nelle sue marche. Vuota trova tutto. */
export function matchesSearch(row: GroupRow, query: string): boolean {
  const q = fold(query);
  if (!q) return true;
  return [row.group.name, ...row.variants.map(brandText)].some((t) => fold(t).includes(q));
}

/**
 * Sotto il nome del prodotto: «Nessuna marca», la marca col suo nome e la confezione
 * («Svelto Maxipacco · 3 Litro») o quante e quali («2 marche: Svelto, Dexal»; la stessa
 * due volte con la confezione).
 */
export function marcheText(
  variants: readonly (Named & Pick<DispensaProduct, 'packageQty' | 'unit'>)[],
): string {
  if (variants.length === 0) return 'Nessuna marca';
  if (variants.length === 1) {
    const [v] = variants as [Named & Pick<DispensaProduct, 'packageQty' | 'unit'>];
    return [brandText(v), sizeText(v)].filter(Boolean).join(' · ') || 'Una marca';
  }
  const names = variants.map((v) => brandText(v) || 'senza marca');
  const twice = (name: string) => names.filter((n) => n === name).length > 1;
  const shown = variants.map((v, i) => {
    const name = names[i] ?? '';
    const size = sizeText(v);
    return twice(name) && size ? `${name} ${size}` : name;
  });
  return `${variants.length} marche: ${shown.join(', ')}`;
}

/** Le varianti di una voce, in ordine. */
export const variantsOf = (groupId: string, products: readonly DispensaProduct[]) =>
  products.filter((p) => p.groupId === groupId).sort(byVariant);

/**
 * I prodotti divisi per categoria, nell'ordine scelto dall'utente (`position`, poi il nome),
 * ognuno con le sue marche; le categorie vuote ci sono (sono dell'utente). «Senza categoria»
 * in fondo, solo se ha prodotti: anche quelli la cui categoria non c'è più.
 */
export function groupSections(
  groups: readonly DispensaGroup[],
  products: readonly DispensaProduct[],
  sections: readonly DispensaSection[],
): GroupSection[] {
  const known = new Set(sections.map((s) => s.id));
  const rowsOf = (list: DispensaGroup[]) =>
    list.sort(byName).map((group) => ({ group, variants: variantsOf(group.id, products) }));
  const result: GroupSection[] = [...sections]
    .sort((a, b) => a.position - b.position || collator.compare(a.name, b.name))
    .map((s) => ({
      key: s.id,
      title: s.name,
      section: s,
      rows: rowsOf(groups.filter((g) => g.sectionId === s.id)),
    }));
  const loose = groups.filter((g) => !g.sectionId || !known.has(g.sectionId));
  if (loose.length > 0)
    result.push({ key: 'none', title: 'Senza categoria', section: null, rows: rowsOf(loose) });
  return result;
}

/** Scorta corrente da un elenco di movimenti: Σ carichi − Σ scarichi. */
export const stockFromMovements = (movements: readonly DispensaMovement[]): number =>
  movements.reduce((sum, m) => sum + (m.type === 'add' ? m.quantity : -m.quantity), 0);

// ─── Quanto ce n'è ───────────────────────────────────────────────────────────

/** I livelli di una voce, da 0 a 3. */
export const LEVELS = ['Terminato', 'Poco', 'Medio', 'Tanto'] as const;
export type Level = 0 | 1 | 2 | 3;

/** Il livello sulla scala 0–3, anche se arriva fuori (il DB lo tiene già lì). */
export const levelOf = (level: number | null): Level | null =>
  level === null ? null : (Math.min(3, Math.max(0, Math.round(level))) as Level);

export type CountUnit = NonNullable<DispensaGroup['countUnit']>;

/** Le unità in cui una voce conta le soglie, a parole (al plurale, come dopo un numero). */
export const COUNT_UNITS: Record<CountUnit, string> = {
  l: 'litri',
  kg: 'kg',
  lavaggio: 'lavaggi',
  capsula: 'capsule',
  rotolo: 'rotoli',
  strappo: 'strappi',
};

type GroupLike = Pick<DispensaGroup, 'tracking' | 'level' | 'lowBelow' | 'fullFrom' | 'countUnit'>;
type VariantLike = Pick<DispensaProduct, 'currentStock' | 'packageQty' | 'unit'>;

export interface GroupSummary {
  /** null: a occhio non scelto, a pezzi «basta» senza la soglia di tanto */
  level: Level | null;
  /** i pezzi di tutte le marche */
  pieces: number;
  /** la quantità nell'unità della voce (null se conta a pezzi) */
  amount: number | null;
  /** ti serve: terminato o poco */
  needed: boolean;
  /** «5 pezzi · 4,5 litri · medio», «tanto» */
  text: string;
  /** il totale senza il livello, «5 pezzi · 4,5 litri»; a occhio vuoto */
  total: string;
}

const quantityText = (n: number) => n.toLocaleString('it-IT', { maximumFractionDigits: 2 });
const piecesText = (n: number) => (n === 1 ? '1 pezzo' : `${n} pezzi`);

/**
 * La quantità di tutte le varianti nell'unità della voce, e se è intera: una variante con
 * dei pezzi ma senza una misura che si converte non conta, e la quantità diventa «almeno».
 */
function amountOf(
  unit: CountUnit,
  variants: readonly VariantLike[],
): { amount: number; complete: boolean } {
  let total = 0;
  let complete = true;
  for (const v of variants) {
    const pieces = Math.max(0, v.currentStock);
    const measure = measureOf(v.packageQty, v.unit);
    if (measure?.per === unit) total += pieces * measure.amount;
    else if (pieces > 0) complete = false;
  }
  return { amount: Math.round(total * 10_000) / 10_000, complete };
}

/**
 * A pezzi: terminato con niente; poco sotto la prima soglia (senza: 1 pezzo o meno); poi medio
 * e tanto. Le soglie stanno nell'unità della voce: senza una quantità intera (`measured`
 * null) valgono i pezzi, come senza soglie.
 */
function piecesLevel(group: GroupLike, pieces: number, measured: number | null): Level | null {
  if (pieces <= 0) return 0;
  if (measured === null || group.lowBelow === null ? pieces <= 1 : measured < group.lowBelow)
    return 1;
  if (measured === null || group.fullFrom === null) return null;
  return measured < group.fullFrom ? 2 : 3;
}

/** «4,5 litri», «almeno 2 litri»; niente se non c'è un'unità o se manca tutta la misura. */
function amountText(unit: CountUnit | null, measure: { amount: number; complete: boolean } | null) {
  if (!unit || !measure) return null;
  if (measure.complete) return `${quantityText(measure.amount)} ${COUNT_UNITS[unit]}`;
  return measure.amount > 0 ? `almeno ${quantityText(measure.amount)} ${COUNT_UNITS[unit]}` : null;
}

/**
 * Quanto ce n'è in una voce: a occhio il livello scelto; a pezzi la somma delle varianti,
 * in pezzi e (con un'unità) in litri, chili, lavaggi…, confrontata con le soglie.
 */
export function groupSummary(group: GroupLike, variants: readonly VariantLike[]): GroupSummary {
  if (group.tracking === 'level') {
    const level = levelOf(group.level);
    return {
      level,
      pieces: 0,
      amount: null,
      needed: level !== null && level <= 1,
      text: level === null ? 'livello da scegliere' : LEVELS[level].toLowerCase(),
      total: '',
    };
  }
  const pieces = variants.reduce((n, v) => n + Math.max(0, v.currentStock), 0);
  const measure = group.countUnit ? amountOf(group.countUnit, variants) : null;
  // Senza unità le soglie sono in pezzi; con un'unità valgono solo su una quantità intera.
  const measured = measure ? (measure.complete ? measure.amount : null) : pieces;
  const level = piecesLevel(group, pieces, measured);
  const total = [piecesText(pieces), amountText(group.countUnit, measure)]
    .filter(Boolean)
    .join(' · ');
  return {
    level,
    pieces,
    amount: measure?.amount ?? null,
    needed: level !== null && level <= 1,
    text: level === null ? total : `${total} · ${LEVELS[level].toLowerCase()}`,
    total,
  };
}

/** Le voci che ti servono (terminate o con poco), per id. */
export function neededGroupIds(
  groups: readonly DispensaGroup[],
  products: readonly DispensaProduct[],
): Set<string> {
  return new Set(
    groups
      .filter(
        (g) =>
          groupSummary(
            g,
            products.filter((p) => p.groupId === g.id),
          ).needed,
      )
      .map((g) => g.id),
  );
}

/** Dopo quanti giorni una voce a occhio va ricontrollata. */
export const CHECK_AFTER_DAYS = 21;

/** Da controllare: una voce a occhio mai controllata o non controllata da più di 3 settimane. */
export function needsCheck(
  group: Pick<DispensaGroup, 'tracking' | 'levelCheckedAt'>,
  now: Date,
): boolean {
  if (group.tracking !== 'level') return false;
  if (group.levelCheckedAt === null) return true;
  return now.getTime() - Date.parse(group.levelCheckedAt) > CHECK_AFTER_DAYS * 24 * 60 * 60 * 1000;
}

// ─── Cosa mostra la pagina ───────────────────────────────────────────────────

/** Le scelte di «Mostra»: tutto, quello da comprare, o l'elenco da controllare. */
export type DispensaShow = 'all' | 'needed' | 'check';

export interface DispensaFilter {
  query: string;
  show: DispensaShow;
  /** L'ora di adesso: «Da controllare» dipende dai giorni passati. */
  now: Date;
}

/** La regola unica di ricerca e «Mostra», per la pagina e per il CSV. */
export function passesFilter(row: GroupRow, { query, show, now }: DispensaFilter): boolean {
  if (!matchesSearch(row, query)) return false;
  if (show === 'needed') return groupSummary(row.group, row.variants).needed;
  if (show === 'check') return needsCheck(row.group, now);
  return true;
}
