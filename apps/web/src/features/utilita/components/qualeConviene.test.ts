import { describe, expect, it } from 'vitest';

import { comparePrices, type PriceUnit } from '../../../lib/calc/shopping.ts';
import {
  chooseUnit,
  emptyRow,
  entrySummary,
  type PriceRowInput,
  priceRowOf,
  rowsFrom,
  typeQuantity,
  unitPriceText,
  verdictText,
} from './qualeConviene.ts';

const E = '\u00a0€';

function row(id: number, price: string, quantity: string, unit: PriceUnit): PriceRowInput {
  return { id, price, quantity, unit, unitByHand: true };
}

const cmpOf = (rows: PriceRowInput[]) => comparePrices(rows.map(priceRowOf));

const latte = [row(1, '1,29', '1', 'l'), row(2, '0,75', '500', 'ml')];

describe('verdetto', () => {
  it('con due prodotti dice anche quanto costa di più l’altro', () => {
    expect(verdictText(cmpOf(latte))).toBe(
      `Conviene il 1°: 1,29${E} al litro. Il 2° costa il 16,3% in più.`,
    );
  });
  it('con tre vince il terzo, senza la seconda frase', () => {
    const rows = [row(1, '2', '1', 'l'), row(2, '1,5', '1', 'l'), row(3, '1', '1', 'l')];
    expect(verdictText(cmpOf(rows))).toBe(`Conviene il 3°: 1,00${E} al litro.`);
  });
  it('a pari prezzo convengono tutti i pari', () => {
    const rows = [row(1, '1,29', '1', 'l'), row(2, '1,5', '1', 'l'), row(3, '1,29', '1', 'l')];
    expect(verdictText(cmpOf(rows))).toBe(`Convengono il 1° e il 3°: 1,29${E} al litro.`);
  });
  it('tre alla pari su quattro', () => {
    const rows = [
      row(1, '1,29', '1', 'l'),
      row(2, '1,29', '1', 'l'),
      row(3, '2', '1', 'l'),
      row(4, '1,29', '1', 'l'),
    ];
    expect(verdictText(cmpOf(rows))).toBe(`Convengono il 1°, il 2° e il 4°: 1,29${E} al litro.`);
  });
  it('tutti uguali', () => {
    const rows = [row(1, '1,29', '1', 'l'), row(2, '1,29', '1', 'l')];
    expect(verdictText(cmpOf(rows))).toBe(`Costano uguale: 1,29${E} al litro.`);
  });
  it('tipi diversi', () => {
    const rows = [row(1, '1,29', '1', 'l'), row(2, '9,99', '44', 'lavaggi')];
    expect(verdictText(cmpOf(rows))).toBe(
      'Non si confrontano litri e lavaggi: scegli unità dello stesso tipo.',
    );
  });
  it('un prodotto solo: niente verdetto', () => {
    expect(verdictText(cmpOf([row(1, '1,29', '1', 'l'), row(2, '', '', 'l')]))).toBeNull();
  });
  it('al lavaggio', () => {
    const rows = [row(1, '9,99', '44 lavaggi', 'lavaggi'), row(2, '6', '24', 'lavaggi')];
    expect(verdictText(cmpOf(rows))).toBe(
      `Conviene il 1°: 0,23${E} al lavaggio. Il 2° costa il 10,1% in più.`,
    );
  });
});

describe('prezzo per unità', () => {
  it('i prezzi piccoli si leggono', () => {
    expect(unitPriceText(0.0045, 'strappo')).toBe(`0,0045${E} allo strappo`);
    expect(unitPriceText(0.05, 'capsula')).toBe(`0,050${E} alla capsula`);
    expect(unitPriceText(1.29, 'l')).toBe(`1,29${E} al litro`);
  });
});

describe('l’unità segue il primo prodotto', () => {
  it('scelta sul primo, la prende chi non l’ha scelta', () => {
    const next = chooseUnit([emptyRow(1, 'g'), emptyRow(2, 'g')], 1, 'l');
    expect(next.map((r) => r.unit)).toEqual(['l', 'l']);
    expect(next[1]?.unitByHand).toBe(false);
  });
  it('un’unità scelta a mano non si tocca', () => {
    let rows = chooseUnit([emptyRow(1, 'g'), emptyRow(2, 'g')], 2, 'ml');
    rows = chooseUnit(rows, 1, 'kg');
    expect(rows.map((r) => r.unit)).toEqual(['kg', 'ml']);
  });
  it('l’unità scritta nella quantità', () => {
    const rows = typeQuantity([emptyRow(1, 'g'), emptyRow(2, 'g')], 1, '500 ml');
    expect(rows.map((r) => [r.quantity, r.unit, r.unitByHand])).toEqual([
      ['500 ml', 'ml', true],
      ['', 'ml', false],
    ]);
  });
  it('scritta in un altro prodotto vale solo per lui', () => {
    const rows = typeQuantity([emptyRow(1, 'g'), emptyRow(2, 'g'), emptyRow(3, 'g')], 2, '1 l');
    expect(rows.map((r) => r.unit)).toEqual(['g', 'l', 'g']);
  });
  it('senza unità scritta resta quella di prima', () => {
    const rows = typeQuantity(chooseUnit([emptyRow(1, 'g'), emptyRow(2, 'g')], 2, 'ml'), 2, '500');
    expect(rows[1]).toMatchObject({ quantity: '500', unit: 'ml', unitByHand: true });
  });
  it('tolto il primo, gli altri tengono la loro unità', () => {
    const rows = chooseUnit([emptyRow(1, 'g'), emptyRow(2, 'g')], 1, 'l').filter((r) => r.id !== 1);
    expect(rows[0]?.unit).toBe('l');
  });
});

describe('voce dello storico', () => {
  it('due prodotti', () => {
    expect(entrySummary(latte, cmpOf(latte))).toEqual({
      result: `Conviene il 1°: 1,29${E} al litro`,
      detail: `1 l a 1,29${E} · 500 ml a 0,75${E}`,
    });
  });
  it('un prodotto solo', () => {
    const rows = [row(1, '1,29', '1', 'l'), row(2, '', '', 'l')];
    expect(entrySummary(rows, cmpOf(rows))).toEqual({
      result: `1,29${E} al litro`,
      detail: `1 l a 1,29${E}`,
    });
  });
  it('l’unità scritta non si ripete, e al singolare con 1', () => {
    const rows = [row(1, '2', '4x125 g', 'g'), row(2, '0,5', '1', 'rotoli')];
    // Tipi diversi: niente voce; i due pezzi del dettaglio si provano uno alla volta.
    const one = [rows[0] as PriceRowInput, row(2, '3', '1 kg', 'kg')];
    expect(entrySummary(one, cmpOf(one))?.detail).toBe(`4x125 g a 2,00${E} · 1 kg a 3,00${E}`);
    const rolls = [row(1, '0,5', '1', 'rotoli'), row(2, '3', '12 rotoli', 'rotoli')];
    expect(entrySummary(rolls, cmpOf(rolls))?.detail).toBe(
      `1 rotolo a 0,50${E} · 12 rotoli a 3,00${E}`,
    );
    expect(entrySummary(rows, cmpOf(rows))).toBeNull();
  });
  it('niente voce senza prodotti completi', () => {
    const rows = [emptyRow(1, 'g'), emptyRow(2, 'g')];
    expect(entrySummary(rows, cmpOf(rows))).toBeNull();
  });
});

describe('rowsFrom', () => {
  it('scarta valori rovinati', () => {
    expect(rowsFrom('x')).toBeNull();
    expect(rowsFrom(null)).toBeNull();
    expect(rowsFrom([{ id: 1 }, { id: 2 }])).toBeNull();
    expect(rowsFrom([row(1, '1', '1', 'l')])).toBeNull();
    expect(
      rowsFrom([row(1, '1', '1', 'l'), { ...row(2, '1', '1', 'l'), unit: 'secchi' }]),
    ).toBeNull();
    expect(rowsFrom(Array.from({ length: 7 }, (_, i) => row(i + 1, '1', '1', 'l')))).toBeNull();
  });
  it('tiene righe buone', () => {
    const rows = [row(1, '1,29', '1', 'l'), row(2, '0,75', '500', 'ml')];
    expect(rowsFrom(JSON.parse(JSON.stringify(rows)))).toEqual(rows);
  });
});
