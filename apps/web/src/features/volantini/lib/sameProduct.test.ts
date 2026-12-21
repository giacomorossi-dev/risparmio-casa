import type { RowData } from '@rc/dc/model';
import { describe, expect, test } from 'vitest';
import { calmTitle, isSameProduct, sameProducts } from './sameProduct.ts';
import { cpuMs } from './test-cpu.ts';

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

describe('sameProducts con molte offerte', () => {
  /** Nomi diversi senza numeri: il caso peggiore, ogni nome si confronta con tutti. */
  const names = (n: number) => {
    let seed = 7;
    const next = () => {
      seed = (seed * 1_103_515_245 + 12_345) % 2_147_483_648;
      // I bit bassi di questo generatore si ripetono presto: si usano gli alti.
      return Math.floor(seed / 65_536);
    };
    const word = () =>
      Array.from({ length: 4 + (next() % 6) }, () => String.fromCharCode(97 + (next() % 26))).join(
        '',
      );
    return Array.from({ length: n }, () => `${word()} ${word()} ${word()}`);
  };

  test('2000 offerte si raggruppano in poco tempo', () => {
    const all = names(2000);
    const rows = all.map((n, i) => row(n, `Negozio ${i % 7}`, 1 + (i % 10)));
    let products: ReturnType<typeof sameProducts> = [];
    const ms = cpuMs(() => {
      products = sameProducts(rows);
    });
    // Da solo ~450 ms; prima, confrontando tutte le coppie, ~4 s.
    expect(ms).toBeLessThan(1500);
    // Nomi a caso: quasi tutti restano prodotti diversi.
    expect(products.length).toBeGreaterThan(new Set(all).size * 0.95);
  });

  test('nomi di una lettera uguali sono lo stesso prodotto, e le chiavi non si ripetono', () => {
    const products = sameProducts([row('X 1 kg', 'Conad', 2), row('x 1 kg', 'Lidl', 1)]);
    expect(products).toHaveLength(1);
    const many = sameProducts([row('A', 'Conad', 1), row('B', 'Conad', 1), row('a', 'Lidl', 1)]);
    const keys = many.map((p) => p.key);
    expect(new Set(keys).size).toBe(keys.length);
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
