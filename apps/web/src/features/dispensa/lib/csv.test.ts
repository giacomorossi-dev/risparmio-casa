import { describe, expect, test } from 'vitest';

import { csvFileName, dispensaCsv, downloadedText } from './csv.ts';
import {
  type DispensaGroup,
  type DispensaPack,
  type DispensaProduct,
  type DispensaSection,
  type GroupRow,
  groupSections,
} from './stock.ts';

const STAMP = '2026-01-01T00:00:00.000Z';
const HEADER =
  'Categoria;Prodotto;Marca;Nome;Quantità;Unità;Pezzi;Prezzo;Prezzo per unità;Scorta della marca;Livello;Qualità/risparmio;Note';

let nextId = 0;
const newId = () => `id-${++nextId}`;

const group = (over: Partial<DispensaGroup> & { name: string }): DispensaGroup => ({
  id: newId(),
  sectionId: null,
  tracking: 'pieces',
  level: null,
  levelCheckedAt: null,
  lowBelow: null,
  fullFrom: null,
  countUnit: null,
  createdAt: STAMP,
  updatedAt: STAMP,
  ...over,
});

const pack = (pieces: number, price: number | null): DispensaPack => ({
  id: newId(),
  pieces,
  price,
  unitPrice: null,
});

const marca = (g: DispensaGroup, over: Partial<DispensaProduct> = {}): DispensaProduct => ({
  id: newId(),
  groupId: g.id,
  name: g.name,
  brand: null,
  variantName: null,
  packageQty: null,
  unit: null,
  packs: [pack(1, null)],
  choice: null,
  note: null,
  sectionId: g.sectionId,
  imageUrl: null,
  currentStock: 0,
  tracking: g.tracking,
  createdAt: STAMP,
  updatedAt: STAMP,
  ...over,
});

const section = (id: string, name: string, position: number): DispensaSection => ({
  id,
  name,
  icon: 'package',
  color: 'grigio',
  position,
  createdAt: STAMP,
});

/** Il file coi prodotti di una categoria sola. */
const csvOf = (rows: GroupRow[], title = 'Cucina') =>
  dispensaCsv([{ key: 'c', title, section: null, rows }]);

/** Le righe del file dopo l'intestazione. */
const linesOf = (csv: string) => csv.split('\r\n').slice(1, -1);

/** La riga di un prodotto con una marca sola, divisa in celle. */
const cellsOf = (over: Partial<DispensaProduct>, g = group({ name: 'Latte' })) =>
  linesOf(csvOf([{ group: g, variants: [marca(g, over)] }]))[0]?.split(';') ?? [];

describe('dispensaCsv', () => {
  test('il file dell’esempio: BOM, `;`, virgola nei decimali, a capo anche in fondo', () => {
    const merende = section('m', 'Merende', 0);
    const giardino = section('g', 'Giardino', 1);
    const biscotti = group({ name: 'Biscotti al farro', sectionId: 'm' });
    const miele = group({ name: 'Miele', sectionId: 'm', tracking: 'level', level: 2 });
    const guanti = group({ name: 'Guanti da lavoro', sectionId: 'g' });
    const products = [
      marca(miele, { currentStock: 3 }),
      marca(biscotti, {
        brand: 'Fiordalba',
        packageQty: 0.5,
        unit: 'Kilo',
        packs: [pack(1, 3.2)],
        currentStock: 4,
        choice: 'quality',
      }),
    ];
    const sections = groupSections([guanti, miele, biscotti], products, [giardino, merende]);
    const lines = [
      HEADER,
      'Merende;Biscotti al farro;Fiordalba;;0,5;Kilo;1;3,20;6,40;4;;Qualità;',
      'Merende;Miele;;;;;1;;;;Medio;;',
      'Giardino;Guanti da lavoro;;;;;;;;;Terminato;;',
      '',
    ];
    expect(dispensaCsv(sections)).toBe(`\uFEFF${lines.join('\r\n')}`);
  });

  test('l’ordine della pagina: categorie scelte, prodotti per nome, «Senza categoria» in fondo', () => {
    const groups = [
      group({ name: 'Zucchero' }),
      group({ name: 'Sale', sectionId: 'a' }),
      group({ name: 'Aceto', sectionId: 'a' }),
      group({ name: 'Sapone', sectionId: 'b' }),
    ];
    const sections = [section('a', 'Alimenti', 1), section('b', 'Bagno', 0)];
    const lines = linesOf(dispensaCsv(groupSections(groups, [], sections)));
    expect(lines.map((l) => l.split(';').slice(0, 2).join(' > '))).toEqual([
      'Bagno > Sapone',
      'Alimenti > Aceto',
      'Alimenti > Sale',
      'Senza categoria > Zucchero',
    ]);
  });

  test('una riga per confezione, con prodotto, marca e scorta ripetuti', () => {
    const g = group({ name: 'Detergente' });
    const svelto = marca(g, {
      brand: 'Svelto',
      variantName: 'Ricarica',
      packageQty: 2,
      unit: 'Litro',
      packs: [pack(1, 1.5), pack(4, 5.2)],
      currentStock: 5,
      choice: 'saving',
    });
    const variants = [svelto, marca(g, { brand: 'Dexal' })];
    expect(linesOf(csvOf([{ group: g, variants }]))).toEqual([
      'Cucina;Detergente;Svelto;Ricarica;2;Litro;1;1,50;0,75;5;;Risparmio;',
      'Cucina;Detergente;Svelto;Ricarica;2;Litro;4;5,20;0,65;5;;Risparmio;',
      'Cucina;Detergente;Dexal;;;;1;;;0;;;',
    ]);
  });

  test('quello che manca è vuoto, e con lui il prezzo per unità', () => {
    // Quantità, unità, pezzi, prezzo, prezzo per unità.
    const cells = (over: Partial<DispensaProduct>) =>
      cellsOf({ packageQty: 2, unit: 'Litro', packs: [pack(1, 3)], ...over }).slice(4, 9);
    expect(cells({})).toEqual(['2', 'Litro', '1', '3,00', '1,50']);
    expect(cells({ packs: [pack(1, null)] })).toEqual(['2', 'Litro', '1', '', '']);
    expect(cells({ packageQty: null })).toEqual(['', 'Litro', '1', '3,00', '']);
    expect(cells({ unit: null })).toEqual(['2', '', '1', '3,00', '']);
    // Un omaggio non è un prezzo che manca.
    expect(cells({ packs: [pack(1, 0)] })).toEqual(['2', 'Litro', '1', '0,00', '0,00']);
  });

  test('numeri senza punto delle migliaia: quantità al più 4 decimali, prezzi da 2 a 4', () => {
    const big = cellsOf({ packageQty: 1500, unit: 'g', packs: [pack(1, 1234.5)] });
    expect(big.slice(4, 9)).toEqual(['1500', 'g', '1', '1234,50', '0,823']);
    expect(cellsOf({ packageQty: 0.123456 })[4]).toBe('0,1235');
    expect(cellsOf({ packageQty: 3, unit: 'l', packs: [pack(1, 2)] })[8]).toBe('0,6667');
  });

  test('scorta: a occhio vuota col livello, a pezzi finita è 0 e Terminato', () => {
    const stock = (over: Partial<DispensaProduct>, g?: DispensaGroup) =>
      cellsOf(over, g).slice(9, 11);
    const sale = group({ name: 'Sale', tracking: 'level', level: 3 });
    expect(stock({ currentStock: 2 }, sale)).toEqual(['', 'Tanto']);
    expect(stock({}, group({ name: 'Pepe', tracking: 'level' }))).toEqual(['', '']);
    expect(stock({ currentStock: 0 })).toEqual(['0', 'Terminato']);
    expect(stock({ currentStock: 1 })).toEqual(['1', 'Poco']);
  });

  test('testo con `;`, virgolette o a capo: tra virgolette, quelle interne raddoppiate', () => {
    const endsWithNote = (note: string, cell: string) => {
      const g = group({ name: 'Latte' });
      const csv = csvOf([{ group: g, variants: [marca(g, { note })] }]);
      expect(csv.endsWith(`;Terminato;;${cell}\r\n`), csv).toBe(true);
    };
    endsWithNote('uno;due', '"uno;due"');
    endsWithNote('detto "buono"', '"detto ""buono"""');
    endsWithNote('uno\ndue', '"uno\ndue"');
    endsWithNote('=A1;B1', '"\'=A1;B1"');
    endsWithNote('caffè, perché no', 'caffè, perché no');
  });

  test('testo che sembra una formula: apostrofo davanti, in ogni colonna di testo', () => {
    for (const text of ['=1+1', '+1', '-1', '@x', '\tx'])
      expect(cellsOf({ brand: text })[2]).toBe(`'${text}`);
    expect(cellsOf({ brand: '\rx' })[2]).toBe('"\'\rx"');
    expect(cellsOf({ brand: 'a=1' })[2]).toBe('a=1');
    const g = group({ name: '=nome' });
    const variants = [marca(g, { variantName: '+n', unit: '@u', note: '-nota' })];
    expect(linesOf(csvOf([{ group: g, variants }], '=cat'))).toEqual([
      "'=cat;'=nome;;'+n;;'@u;1;;;0;Terminato;;'-nota",
    ]);
  });
});

test('csvFileName: il giorno del posto, anche dopo mezzanotte', () => {
  expect(csvFileName(new Date(2026, 11, 30, 18, 0))).toBe('dispensa-2026-12-30.csv');
  expect(csvFileName(new Date(2026, 11, 31, 0, 30))).toBe('dispensa-2026-12-31.csv');
});

test('downloadedText: uno o tanti', () => {
  expect(downloadedText(1)).toBe('Scaricato 1 prodotto');
  expect(downloadedText(12)).toBe('Scaricati 12 prodotti');
});
