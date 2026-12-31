// Il CSV della Dispensa, per Excel e LibreOffice in italiano: `;` tra le colonne, la virgola
// nei decimali, UTF-8 col BOM (senza, Excel sbaglia gli accenti). Una riga per confezione,
// con prodotto e marca ripetuti. Funzioni pure: il download sta in `DownloadCsv`.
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
const SEPARATOR = ';';
const END_OF_LINE = '\r\n';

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
 * Un testo scritto dall'utente: se comincia come una formula ha un apostrofo davanti, così il
 * foglio di calcolo non la esegue; con `;`, virgolette o a capo va tra virgolette.
 */
function textCell(text: string | null): string {
  if (!text) return '';
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[;"\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** «1234,50»: senza € né punto delle migliaia (`euro` li mette, e non sarebbe un numero). */
const numberCell = (n: number | null, minDecimals = 0): string =>
  n === null
    ? ''
    : n.toLocaleString('it-IT', {
        useGrouping: false,
        minimumFractionDigits: minDecimals,
        maximumFractionDigits: 4,
      });

const priceCell = (n: number | null) => numberCell(n, 2);

/** Le celle di una confezione: dalla marca alla scorta e, dopo il livello, scelta e note. */
interface BrandCells {
  before: string[];
  after: string[];
}

/** Un prodotto senza marche: le stesse colonne, vuote. */
const NO_BRAND: BrandCells = { before: Array<string>(8).fill(''), after: ['', ''] };

const brandCells = (product: DispensaProduct, pack: DispensaPack): BrandCells => ({
  before: [
    textCell(product.brand),
    textCell(product.variantName),
    numberCell(product.packageQty),
    textCell(product.unit),
    numberCell(pack.pieces),
    priceCell(pack.price),
    // `unitPrice` non guarda l'unità: senza, non si saprebbe di cosa è il prezzo.
    priceCell(product.unit ? unitPrice(product, pack) : null),
    // A occhio la scorta non si conta: c'è solo il livello.
    product.tracking === 'level' ? '' : numberCell(Math.max(0, product.currentStock)),
  ],
  after: [product.choice ? CHOICES[product.choice] : '', textCell(product.note)],
});

function productLines(category: string, { group, variants }: GroupRow): string[] {
  const { level } = groupSummary(group, variants);
  const brands = variants.flatMap((v) => v.packs.map((pack) => brandCells(v, pack)));
  return (brands.length > 0 ? brands : [NO_BRAND]).map(({ before, after }) =>
    [
      textCell(category),
      textCell(group.name),
      ...before,
      level === null ? '' : LEVELS[level],
      ...after,
    ].join(SEPARATOR),
  );
}

/** Il testo del file, con le righe nell'ordine delle categorie e dei prodotti ricevuti. */
export function dispensaCsv(sections: readonly GroupSection[]): string {
  const lines = [
    HEADER.join(SEPARATOR),
    ...sections.flatMap((s) => s.rows.flatMap((row) => productLines(s.title, row))),
  ];
  return BOM + lines.map((line) => line + END_OF_LINE).join('');
}

/** «dispensa-2026-12-30.csv», col giorno di casa (non UTC: dopo mezzanotte sarebbe ieri). */
export const csvFileName = (now: Date): string => `dispensa-${localDay(now)}.csv`;
