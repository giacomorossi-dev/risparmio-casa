import type { RowData } from '@rc/dc/model';
import { describe, expect, test } from 'vitest';
import { calmTitle, isSameProduct, sameProducts } from './sameProduct.ts';

const row = (productName: string, flyerName: string, price: number | null): RowData => ({
  productName,
  productImage: null,
  price,
  flyerName,
  flyerUrl: `https://dc.test/${flyerName}`,
  validUntil: '2026-12-24',
});

const PRIL = 'Detersivo per Lavastoviglie Pril Excellence Premium 5 in 1, 16 capsule';

describe('sameProducts', () => {
  test('the same product in several shops is one, even with a misread letter', () => {
    const [pril, ...rest] = sameProducts([
      row(PRIL, 'Conad', 1),
      row(PRIL, 'Conad City', 1),
      row(
        'DETERSIGIVO PER LAVASTOVIGLIE PRIL EXCELLENCE PREMIUM 5 in 1, 16 capsule',
        'Spazio Conad',
        1,
      ),
    ]);
    expect(rest).toEqual([]);
    expect(pril?.offers.map((o) => o.flyerName)).toEqual(['Conad', 'Conad City', 'Spazio Conad']);
    expect(pril?.name).toBe(PRIL);
  });

  test('different sizes stay apart', () => {
    const products = sameProducts([
      row('PIZZA 24X38 ITALPIZZA salamino 550 g', 'Conad', 1),
      row('PIZZA 26X38 ITALPIZZA prosciutto 570 g', 'Conad', 1.99),
    ]);
    expect(products).toHaveLength(2);
  });

  test('one offer per shop, the cheapest', () => {
    const [p] = sameProducts([row(PRIL, 'Conad', 2.49), row(PRIL, 'Conad', 1.99)]);
    expect(p?.offers.map((o) => o.price)).toEqual([1.99]);
    expect(p?.low).toBe(1.99);
  });

  test('cheapest products first, products without a price last', () => {
    const products = sameProducts([
      row('Gelato Algida 500 g', 'Coop', null),
      row('Burro Prealpi 250 g', 'Coop', 2.5),
      row('Latte intero 1 l', 'Coop', 1.19),
    ]);
    expect(products.map((p) => p.low)).toEqual([1.19, 2.5, null]);
  });
});

test('calmTitle softens all-caps titles only', () => {
  expect(calmTitle('BUONE FESTE')).toBe('Buone feste');
  expect(calmTitle('Buone Feste')).toBe('Buone Feste');
});

describe('isSameProduct', () => {
  test('una lettera sbagliata e le maiuscole non contano', () => {
    expect(isSameProduct('DETERSIGIVO Pril 16 capsule', 'Detersivo Pril 16 capsule')).toBe(true);
  });
  test('numeri diversi sono prodotti diversi', () => {
    expect(isSameProduct('Italpizza 24x38', 'Italpizza 26x38')).toBe(false);
  });
});
