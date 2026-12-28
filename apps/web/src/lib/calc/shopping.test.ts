import { describe, expect, it, test } from 'vitest';
import {
  comparePrices,
  measureOf,
  priceChange,
  readQuantity,
  unitPriceDecimals,
  unitPriceOf,
  voucherDeal,
} from './shopping.ts';

describe('unitPriceOf', () => {
  it('al kg, al litro, al pezzo', () => {
    expect(unitPriceOf(1.29, 1, 'l')).toEqual({ value: 1.29, per: 'l' });
    expect(unitPriceOf(0.75, 500, 'ml')).toEqual({ value: 1.5, per: 'l' });
    expect(unitPriceOf(0.66, 33, 'cl')).toEqual({ value: 2, per: 'l' });
    expect(unitPriceOf(2, 500, 'g')).toEqual({ value: 4, per: 'kg' });
    expect(unitPriceOf(3, 1.5, 'kg')).toEqual({ value: 2, per: 'kg' });
    expect(unitPriceOf(4.8, 16, 'pz')).toEqual({ value: 0.3, per: 'pz' });
  });
  it('quantità zero o negativa → null', () => {
    expect(unitPriceOf(1, 0, 'g')).toBeNull();
    expect(unitPriceOf(1, -2, 'g')).toBeNull();
  });
});

describe('comparePrices', () => {
  it('il più conveniente e quanto costano di più gli altri', () => {
    const r = comparePrices([
      { price: 1.29, quantity: 1, unit: 'l' },
      { price: 0.75, quantity: 500, unit: 'ml' },
    ]);
    expect(r.mixed).toBe(false);
    expect(r.winners).toEqual([0]);
    expect(r.rows[0]).toEqual({ value: 1.29, per: 'l', extraPct: 0 });
    expect(r.rows[1]?.value).toBeCloseTo(1.5);
    expect(r.rows[1]?.extraPct).toBeCloseTo(16.28, 1);
  });
  it('le righe incomplete restano fuori dal confronto', () => {
    const r = comparePrices([
      null,
      { price: 2, quantity: 500, unit: 'g' },
      null,
      { price: 3, quantity: 1, unit: 'kg' },
    ]);
    expect(r.rows[0]).toBeNull();
    expect(r.rows[2]).toBeNull();
    expect(r.rows[1]?.extraPct).toBeCloseTo(33.33, 1);
    expect(r.rows[3]).toEqual({ value: 3, per: 'kg', extraPct: 0 });
    expect(r.winners).toEqual([3]);
  });
  it('a pari prezzo convengono tutti e due', () => {
    const r = comparePrices([
      { price: 1, quantity: 1, unit: 'kg' },
      { price: 0.5, quantity: 500, unit: 'g' },
    ]);
    expect(r.winners).toEqual([0, 1]);
    expect(r.allEqual).toBe(true);
    expect(r.rows[1]?.extraPct).toBe(0);
  });
  it('un pareggio non lo decidono gli arrotondamenti', () => {
    const r = comparePrices([
      { price: 0.3, quantity: 3, unit: 'pz' },
      { price: 0.1, quantity: 1, unit: 'pz' },
    ]);
    expect(r.winners).toEqual([0, 1]);
    expect(r.rows[1]?.extraPct).toBe(0);
  });
  it('con un prodotto solo non c’è un più conveniente', () => {
    const r = comparePrices([{ price: 1, quantity: 1, unit: 'kg' }, null]);
    expect(r.winners).toEqual([]);
    expect(r.allEqual).toBe(false);
    expect(r.rows[0]).toEqual({ value: 1, per: 'kg', extraPct: null });
  });
  it('unità di tipo diverso non si confrontano', () => {
    const r = comparePrices([
      { price: 1, quantity: 1, unit: 'kg' },
      { price: 1, quantity: 1, unit: 'l' },
    ]);
    expect(r.mixed).toBe(true);
    expect(r.winners).toEqual([]);
    expect(r.rows.map((x) => x?.extraPct)).toEqual([null, null]);
  });
  it('niente righe complete → nessun migliore', () => {
    expect(comparePrices([null, null])).toEqual({
      rows: [null, null],
      winners: [],
      allEqual: false,
      mixed: false,
    });
  });
});

describe('comparePrices per uso e pari prezzo', () => {
  it('al lavaggio', () => {
    const cmp = comparePrices([
      { price: 9.99, quantity: 44, unit: 'lavaggi' },
      { price: 6, quantity: 24, unit: 'lavaggi' },
    ]);
    expect(cmp.rows[0]).toMatchObject({ per: 'lavaggio' });
    expect(cmp.winners).toEqual([0]);
  });
  it('lavaggi e capsule non si confrontano', () => {
    const cmp = comparePrices([
      { price: 9.99, quantity: 44, unit: 'lavaggi' },
      { price: 3, quantity: 10, unit: 'capsule' },
    ]);
    expect(cmp.mixed).toBe(true);
    expect(cmp.winners).toEqual([]);
  });
  it('rotoli e strappi sono tipi diversi', () => {
    const cmp = comparePrices([
      { price: 3, quantity: 12, unit: 'rotoli' },
      { price: 3, quantity: 1800, unit: 'strappi' },
    ]);
    expect(cmp.rows.map((r) => r?.per)).toEqual(['rotolo', 'strappo']);
    expect(cmp.mixed).toBe(true);
  });
  it('a pari prezzo vincono tutti i pari', () => {
    const cmp = comparePrices([
      { price: 1.29, quantity: 1, unit: 'l' },
      { price: 1.5, quantity: 1, unit: 'l' },
      { price: 1.29, quantity: 1000, unit: 'ml' },
    ]);
    expect(cmp.winners).toEqual([0, 2]);
    expect(cmp.allEqual).toBe(false);
    expect(cmp.rows[2]?.extraPct).toBe(0);
  });
  it('tutti uguali', () => {
    const cmp = comparePrices([
      { price: 1.29, quantity: 1, unit: 'l' },
      { price: 1.29, quantity: 1, unit: 'l' },
    ]);
    expect(cmp).toMatchObject({ winners: [0, 1], allEqual: true });
  });
});

describe('readQuantity', () => {
  it.each([
    ['500 ml', 500, 'ml', '500'],
    ['1,5l', 1.5, 'l', '1,5'],
    ['1,5 L', 1.5, 'l', '1,5'],
    ['4x125 g', 500, 'g', '4x125'],
    ['4x125g', 500, 'g', '4x125'],
    ['6 x 1,5 l', 9, 'l', '6 x 1,5'],
    ['1.500 g', 1500, 'g', '1.500'],
    ['1 kg', 1, 'kg', '1'],
    ['30 lavaggi', 30, 'lavaggi', '30'],
    ['1 rotolo', 1, 'rotoli', '1'],
    ['2 litri', 2, 'l', '2'],
    ['500', 500, null, '500'],
  ] as const)('%s', (input, quantity, unit, text) => {
    expect(readQuantity(input)).toEqual({ quantity, unit, text });
  });
  it('solo l’unità: quantità incompleta', () => {
    const r = readQuantity('ml');
    expect(r.unit).toBe('ml');
    expect(r.quantity).toBeNaN();
  });
});

describe('measureOf (quanto c’è in una confezione)', () => {
  test.each([
    [0.5, 'Litro', { per: 'l', amount: 0.5 }],
    [500, 'ml', { per: 'l', amount: 0.5 }],
    [75, 'cl', { per: 'l', amount: 0.75 }],
    [250, 'g', { per: 'kg', amount: 0.25 }],
    [1, 'Kilo', { per: 'kg', amount: 1 }],
    [80, 'Lavaggio', { per: 'lavaggio', amount: 80 }],
    [30, 'capsule', { per: 'capsula', amount: 30 }],
    [1, 'Unità', { per: 'pz', amount: 1 }],
    [6, ' pezzi ', { per: 'pz', amount: 6 }],
    // Le unità scritte per intero, come le suggerisce la pagina della variante.
    [500, 'Grammo', { per: 'kg', amount: 0.5 }],
    [250, 'grammi', { per: 'kg', amount: 0.25 }],
    [1, 'Chilogrammo', { per: 'kg', amount: 1 }],
    [2, 'kilogrammi', { per: 'kg', amount: 2 }],
    [750, 'Millilitri', { per: 'l', amount: 0.75 }],
    [33, 'centilitro', { per: 'l', amount: 0.33 }],
  ])('%s %s', (qty, unit, measure) => {
    expect(measureOf(qty, unit)).toEqual(measure);
  });

  test('senza quantità, senza unità o con un’unità che non si legge: niente', () => {
    expect(measureOf(null, 'Litro')).toBeNull();
    expect(measureOf(0, 'Litro')).toBeNull();
    expect(measureOf(1, null)).toBeNull();
    expect(measureOf(1, 'Pacco da 100')).toBeNull();
    expect(measureOf(1, 'Confezione da 12 500 strappi 2 veli')).toBeNull();
  });
});

describe('unitPriceDecimals', () => {
  it.each([
    [1.29, 2],
    [0.1, 2],
    [0.05, 3],
    [0.01, 3],
    [0.0045, 4],
    [0, 2],
  ])('%s → %s', (value, decimals) => {
    expect(unitPriceDecimals(value)).toBe(decimals);
  });
});

describe('priceChange (che sconto è)', () => {
  it('sconto in percentuale e risparmio', () => {
    const r = priceChange(2.49, 1.79);
    expect(r?.discountPct).toBeCloseTo(28.11, 2);
    expect(r?.saving).toBeCloseTo(0.7);
  });
  it('se costa di più lo sconto è negativo', () => {
    expect(priceChange(2, 2.5)?.discountPct).toBe(-25);
  });
  it('prezzo di prima zero o negativo → null', () => {
    expect(priceChange(0, 1)).toBeNull();
  });
});

describe('voucherDeal (buono spesa)', () => {
  it('quanto manca e sconto reale alla soglia', () => {
    const r = voucherDeal(30, 5, 25.5);
    expect(r?.missing).toBeCloseTo(4.5);
    expect(r?.realPct).toBeCloseTo(16.67, 2);
  });
  it('oltre la soglia lo sconto reale scende', () => {
    const r = voucherDeal(30, 5, 50);
    expect(r?.missing).toBe(0);
    expect(r?.realPct).toBe(10);
  });
  it('senza spesa: tutta la soglia', () => {
    expect(voucherDeal(30, 5, 0)?.missing).toBe(30);
  });
  it('soglia zero o negativa → null', () => {
    expect(voucherDeal(0, 5, 10)).toBeNull();
  });
});
