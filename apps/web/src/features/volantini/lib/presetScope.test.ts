import type { Flyer, Preset } from '@rc/dc/model';
import { describe, expect, test } from 'vitest';

import {
  mergeResults,
  type PresetResult,
  presetsOfProduct,
  presetsOfShop,
  presetsText,
  scopedPresets,
  searchedNames,
  shopCount,
  sortedPresets,
} from './presetScope.ts';

const SUP: Preset = {
  id: 's',
  name: 'Supermercati',
  retailers: ['coop', 'conad'],
  products: [{ name: 'latte' }, { name: 'gelato' }],
  createdAt: 1,
  updatedAt: 1,
};
const DIS: Preset = {
  id: 'd',
  name: 'Discount',
  retailers: ['lidl', 'conad'],
  products: [{ name: 'Latte' }, { name: 'caffè' }],
  createdAt: 2,
  updatedAt: 2,
};
const names = (presets: readonly Preset[]) => presets.map((p) => p.name);

describe('preset insieme', () => {
  test('in ordine alfabetico', () => {
    expect(names(sortedPresets([SUP, DIS]))).toEqual(['Discount', 'Supermercati']);
  });

  test('il filtro: tutti, uno, o tutti se quello scelto non c\u2019è più', () => {
    expect(names(scopedPresets([SUP, DIS], null))).toEqual(['Discount', 'Supermercati']);
    expect(names(scopedPresets([SUP, DIS], 'sparito'))).toEqual(['Discount', 'Supermercati']);
    expect(names(scopedPresets([SUP, DIS], 's'))).toEqual(['Supermercati']);
  });

  test('i preset di un prodotto, senza maiuscole né accenti', () => {
    expect(names(presetsOfProduct([SUP, DIS], 'LATTE'))).toEqual(['Discount', 'Supermercati']);
    expect(names(presetsOfProduct([SUP, DIS], 'caffe'))).toEqual(['Discount']);
  });

  test("i preset di un'insegna", () => {
    expect(names(presetsOfShop([SUP, DIS], 'conad'))).toEqual(['Discount', 'Supermercati']);
    expect(names(presetsOfShop([SUP, DIS], 'coop'))).toEqual(['Supermercati']);
    expect(presetsOfShop([SUP, DIS], undefined)).toEqual([]);
  });

  test('i nomi, separati da una virgola', () => {
    expect(presetsText([DIS, SUP])).toBe('Discount, Supermercati');
  });

  test('i prodotti cercati: preset in ordine, un nome una volta', () => {
    expect(searchedNames([SUP, DIS])).toEqual(['Latte', 'caffè', 'gelato']);
  });

  test('quante insegne si leggono, con la bozza al posto del preset che si modifica', () => {
    expect(shopCount([SUP, DIS], { id: 's', retailers: ['coop'] })).toBe(3);
    expect(shopCount([SUP, DIS], { id: null, retailers: ['md'] })).toBe(4);
  });
});

describe('mergeResults', () => {
  const flyer = (url: string, products: NonNullable<Flyer['products']>): Flyer => ({
    name: 'Conad',
    imageUrl: '',
    category: { name: 'Iper e super', url: '' },
    url,
    products,
  });
  const LATTE = { name: 'Latte 1 l', imageUrl: null, page: 2, price: 1, query: 'latte' };
  const CAFFE = { name: 'Caffè', imageUrl: null, page: 3, price: 3, query: 'caffè' };
  const RESULTS: PresetResult[] = [
    { presetId: 's', flyers: [flyer('u1', [LATTE]), flyer('u2', [])] },
    { presetId: 'd', flyers: [flyer('u1', [{ ...LATTE }, CAFFE])] },
  ];
  const shape = (flyers: Flyer[]) => flyers.map((f) => [f.url, f.products?.length]);

  test('lo stesso volantino una volta, con i prodotti di tutti senza doppioni', () => {
    expect(shape(mergeResults(RESULTS, new Set(['s', 'd'])))).toEqual([
      ['u1', 2],
      ['u2', 0],
    ]);
  });

  test('solo i risultati dei preset scelti', () => {
    expect(shape(mergeResults(RESULTS, new Set(['d'])))).toEqual([['u1', 2]]);
    expect(shape(mergeResults(RESULTS, new Set(['s'])))).toEqual([
      ['u1', 1],
      ['u2', 0],
    ]);
  });
});
