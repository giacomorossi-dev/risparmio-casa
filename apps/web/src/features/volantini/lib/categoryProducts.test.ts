import type { Preset, ProductCategories } from '@rc/dc/model';
import { describe, expect, test } from 'vitest';
import { assignMany, categoryCounts, filterProducts, presetProducts } from './categoryProducts.ts';

const preset = (id: string, names: string[]): Preset => ({
  id,
  name: id,
  retailers: [],
  products: names.map((name) => ({ name })),
  createdAt: 1,
  updatedAt: 1,
});

const c: ProductCategories = {
  list: [
    { id: 'a', name: 'Alimenti', icon: 'carrot', color: 'menta' },
    { id: 'p', name: 'Pulizia casa', icon: 'spray-can', color: 'lavanda' },
    { id: 'v', name: 'Vuota', icon: 'tag', color: 'grigio' },
  ],
  byProduct: { latte: 'a', burro: 'a', pril: 'p' },
};
const products = ['Burro', 'Latte', 'pasta', 'Pril'];

describe('presetProducts', () => {
  test('i prodotti di tutti i preset, una volta sola per nome, in ordine alfabetico', () => {
    expect(
      presetProducts([preset('a', ['Latte', 'pasta']), preset('b', ['latte ', 'Burro'])]),
    ).toEqual(['Burro', 'Latte', 'pasta']);
  });
});

describe('filterProducts', () => {
  test('per nome, senza maiuscole', () => {
    expect(filterProducts(products, c, { text: 'LAT', category: 'tutte' })).toEqual(['Latte']);
  });

  test('senza categoria, o di una categoria', () => {
    expect(filterProducts(products, c, { text: '', category: 'nessuna' })).toEqual(['pasta']);
    expect(filterProducts(products, c, { text: '', category: 'a' })).toEqual(['Burro', 'Latte']);
  });

  test('una categoria che non c’è più vale tutte', () => {
    expect(filterProducts(products, c, { text: '', category: 'sparita' })).toEqual(products);
  });
});

describe('categoryCounts', () => {
  test('quanti prodotti per categoria; le categorie senza prodotti non ci sono', () => {
    expect(Object.fromEntries(categoryCounts(products, c))).toEqual({ a: 2, p: 1 });
  });
});

describe('assignMany', () => {
  test('dà la stessa categoria a più prodotti e lascia le altre', () => {
    const after = assignMany(c, ['Pril', 'pasta'], 'a');
    expect(after.byProduct).toEqual({ latte: 'a', burro: 'a', pril: 'a', pasta: 'a' });
  });

  test('con null toglie la categoria', () => {
    expect(assignMany(c, ['latte', 'Burro'], null).byProduct).toEqual({ pril: 'p' });
  });
});
