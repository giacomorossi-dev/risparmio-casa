import type { RowData } from '@rc/dc/model';
import { describe, expect, test } from 'vitest';
import { activeFilterCount, filterOffers, NO_OFFER_FILTER, shopsOf } from './offerFilters.ts';

const row = (productName: string, flyerName: string, validUntil: string | null): RowData => ({
  productName,
  productImage: null,
  price: 1,
  flyerName,
  flyerUrl: `https://dc.test/${flyerName}`,
  validUntil,
});
const ROWS = [
  row('PIZZA 24X38 ITALPIZZA', 'Conad', '2026-12-24'),
  row('Caffè Lavazza', 'Coop', '2026-12-31'),
  row('Pizza Cameo', 'Lidl', null),
];
const names = (rows: RowData[]) => rows.map((r) => r.productName);

test('no filter keeps everything', () => {
  expect(filterOffers(ROWS, NO_OFFER_FILTER)).toEqual(ROWS);
});

test('text: part of the name, without case or accents', () => {
  expect(names(filterOffers(ROWS, { ...NO_OFFER_FILTER, text: 'italp' }))).toEqual([
    'PIZZA 24X38 ITALPIZZA',
  ]);
  expect(names(filterOffers(ROWS, { ...NO_OFFER_FILTER, text: ' CAFFE ' }))).toEqual([
    'Caffè Lavazza',
  ]);
});

test('hidden shops', () => {
  const f = { ...NO_OFFER_FILTER, hiddenShops: new Set(['Conad']) };
  expect(names(filterOffers(ROWS, f))).toEqual(['Caffè Lavazza', 'Pizza Cameo']);
});

test('valid at least until a day: offers without an end date always pass', () => {
  const f = { ...NO_OFFER_FILTER, validUntil: '2026-12-25' };
  expect(names(filterOffers(ROWS, f))).toEqual(['Caffè Lavazza', 'Pizza Cameo']);
  expect(filterOffers(ROWS, { ...NO_OFFER_FILTER, validUntil: '2026-12-24' })).toHaveLength(3);
});

test('shopsOf: each shop once, in alphabetical order', () => {
  expect(shopsOf([...ROWS, row('Latte', 'Conad', null)])).toEqual(['Conad', 'Coop', 'Lidl']);
});

describe('activeFilterCount', () => {
  const none = NO_OFFER_FILTER;
  test('preset, negozi nascosti e data contano uno ciascuno; il nome no', () => {
    expect(activeFilterCount(null, { ...none, text: 'latte' }, ['Conad'])).toBe(0);
    expect(
      activeFilterCount(
        'spesa',
        { ...none, hiddenShops: new Set(['Conad']), validUntil: '2026-12-31' },
        ['Conad', 'Lidl'],
      ),
    ).toBe(3);
  });

  test('un negozio nascosto che non è più tra i risultati non conta', () => {
    expect(activeFilterCount(null, { ...none, hiddenShops: new Set(['Conad']) }, ['Lidl'])).toBe(0);
  });
});
