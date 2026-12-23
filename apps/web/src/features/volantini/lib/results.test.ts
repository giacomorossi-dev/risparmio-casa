import type { RowData } from '@rc/dc/model';
import { describe, expect, test } from 'vitest';
import { differentPrices, groupByQuery } from './results.ts';

const row = (productName: string, over: Partial<RowData> = {}): RowData => ({
  productName,
  productImage: null,
  price: 1,
  flyerName: 'Conad',
  flyerUrl: 'u',
  validUntil: '2026-10-20',
  ...over,
});
const names = (rows: RowData[]) => rows.map((r) => r.productName);

describe('groupByQuery', () => {
  const groups = (rows: RowData[], queries: string[]) =>
    groupByQuery(rows, queries).map((g) => ({
      query: g.query,
      rows: names(g.rows),
    }));

  test('the same product spelled differently in two presets is one group, with both offers', () => {
    // «Coca-Cola» in un preset, «coca cola» nell'altro: per sameRuleName è lo stesso prodotto.
    const rows = [
      row('Coca Cola 1,5 l', { query: 'coca cola', flyerName: 'Lidl' }),
      row('Coca-Cola zero', { query: 'Coca-Cola', flyerName: 'Conad' }),
    ];
    expect(groups(rows, ['coca cola'])).toEqual([
      { query: 'coca cola', rows: ['Coca Cola 1,5 l', 'Coca-Cola zero'] },
    ]);
  });

  test("one group per searched product, in the preset's order, even with no offers", () => {
    const rows = [row('Latte intero', { query: 'latte' }), row('Pane', { query: 'pane' })];
    expect(groups(rows, ['pane', 'nutella', 'latte'])).toEqual([
      { query: 'pane', rows: ['Pane'] },
      { query: 'nutella', rows: [] },
      { query: 'latte', rows: ['Latte intero'] },
    ]);
  });

  test('cheapest first, offers without a price last', () => {
    const rows = [
      row('A', { query: 'latte', price: 2 }),
      row('B', { query: 'latte', price: null }),
      row('C', { query: 'latte', price: 0.99 }),
      row('D', { query: 'latte', price: 1.5 }),
    ];
    expect(groups(rows, ['latte'])).toEqual([{ query: 'latte', rows: ['C', 'D', 'A', 'B'] }]);
  });

  test('the same product typed twice is one group, under its first spelling', () => {
    const rows = [row('A', { query: 'Caffè ' })];
    expect(groups(rows, ['Caffè', ' caffe', 'CAFFÈ'])).toEqual([{ query: 'Caffè', rows: ['A'] }]);
  });

  test('offers for products no longer in the preset are dropped: the next search drops them anyway', () => {
    const rows = [
      row('A', { query: 'burro' }),
      row('B'),
      row('C', { query: 'latte' }),
      row('D', { query: 'burro' }),
    ];
    expect(groups(rows, ['latte'])).toEqual([{ query: 'latte', rows: ['C'] }]);
  });
});

describe('differentPrices', () => {
  test('the same product costs differently in different shops', () => {
    expect(differentPrices([row('A', { price: 1 }), row('A', { price: 2 })])).toBe(true);
    expect(differentPrices([row('A', { price: 1 }), row('A', { price: 1 })])).toBe(false);
  });
  test('an offer without a price does not count as a different price', () => {
    expect(differentPrices([row('A', { price: 1 }), row('A', { price: null })])).toBe(false);
  });
});
