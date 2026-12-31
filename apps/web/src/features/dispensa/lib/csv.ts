// Il file CSV della Dispensa, per Excel e LibreOffice in italiano: `;` tra le colonne,
// virgola nei decimali, UTF-8 con BOM (senza, Excel sbaglia gli accenti). Una riga per
// confezione, con prodotto e marca ripetuti.
import { localDay } from '@rc/dc/model';

import {
  type DispensaPack,
  type DispensaProduct,
  type GroupRow,
  type GroupSection,
  groupSummary,
  LEVELS,
  unitPrice,
} from './stock.ts';

const BOM = '\uFEFF';
const EOL = '\r\n';

const HEADER = [
  'Categoria',
  'Prodotto',
  'Marca',
  'Nome',
  'Quantità',
  'Unità',
  'Pezzi',
  'Prezzo',
  'Prezzo per unità',
  'Scorta della marca',
  'Livello',
  'Qualità/risparmio',
  'Note',
];

const CHOICES = { quality: 'Qualità', saving: 'Risparmio' } as const;

/**
 * Un testo in una cella: un apostrofo davanti a quello che il foglio di calcolo leggerebbe
 * come una formula, e tra virgolette se contiene un separatore.
 */
function textCell(value: string | null): string {
  if (!value) return '';
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[;"\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

const numberCell = (value: number | null, minimumFractionDigits = 0): string =>
  value === null
    ? ''
    : value.toLocaleString('it-IT', {
        useGrouping: false,
        minimumFractionDigits,
        maximumFractionDigits: 4,
      });

const priceCell = (value: number | null) => numberCell(value, 2);

/** Le celle di una confezione; senza marca (o confezione) restano vuote. */
function packCells(variant: DispensaProduct | null, pack: DispensaPack | null): string[] {
  const perUnit = variant?.unit && pack ? unitPrice(variant, pack) : null;
  return [
    numberCell(variant?.packageQty ?? null),
    textCell(variant?.unit ?? null),
    numberCell(pack?.pieces ?? null),
    priceCell(pack?.price ?? null),
    priceCell(perUnit),
  ];
}

/** Le righe di un prodotto: una per confezione di ogni marca, o una sola senza marche. */
function rowLines(category: string, { group, variants }: GroupRow): string[] {
  const { level } = groupSummary(group, variants);
  const line = (variant: DispensaProduct | null, pack: DispensaPack | null) =>
    [
      textCell(category),
      textCell(group.name),
      textCell(variant?.brand ?? null),
      textCell(variant?.variantName ?? null),
      ...packCells(variant, pack),
      // A occhio i pezzi non si contano; a pezzi mai sotto zero, come nella pagina.
      variant && group.tracking === 'pieces' ? numberCell(Math.max(0, variant.currentStock)) : '',
      level === null ? '' : LEVELS[level],
      variant?.choice ? CHOICES[variant.choice] : '',
      textCell(variant?.note ?? null),
    ].join(';');
  if (variants.length === 0) return [line(null, null)];
  return variants.flatMap((v) =>
    v.packs.length === 0 ? [line(v, null)] : v.packs.map((pack) => line(v, pack)),
  );
}

/** Il testo del file: le categorie (coi soli prodotti da scaricare) nell'ordine ricevuto. */
export const dispensaCsv = (sections: readonly GroupSection[]): string =>
  BOM +
  [HEADER.join(';'), ...sections.flatMap((s) => s.rows.flatMap((r) => rowLines(s.title, r)))]
    .map((line) => line + EOL)
    .join('');

/** «dispensa-2026-12-30.csv», col giorno di chi scarica. */
export const csvFileName = (now: Date): string => `dispensa-${localDay(now)}.csv`;

/** L'avviso dopo il download: conta i prodotti, non le righe del file. */
export const downloadedText = (products: number): string =>
  products === 1 ? 'Scaricato 1 prodotto' : `Scaricati ${products} prodotti`;
