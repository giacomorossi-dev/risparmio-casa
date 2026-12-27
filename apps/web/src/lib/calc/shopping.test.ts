import { describe, expect, it } from 'vitest';
import { comparePrices, priceChange, unitPriceOf, voucherDeal } from './shopping.ts';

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
    expect(r.best).toBe(0);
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
    expect(r.best).toBe(3);
  });
  it('a pari prezzo il primo è il più conveniente', () => {
    const r = comparePrices([
      { price: 1, quantity: 1, unit: 'kg' },
      { price: 0.5, quantity: 500, unit: 'g' },
    ]);
    expect(r.best).toBe(0);
    expect(r.rows[1]?.extraPct).toBe(0);
  });
  it('un pareggio non lo decidono gli arrotondamenti', () => {
    const r = comparePrices([
      { price: 0.3, quantity: 3, unit: 'pz' },
      { price: 0.1, quantity: 1, unit: 'pz' },
    ]);
    expect(r.best).toBe(0);
    expect(r.rows[1]?.extraPct).toBe(0);
  });
  it('con un prodotto solo non c’è un più conveniente', () => {
    const r = comparePrices([{ price: 1, quantity: 1, unit: 'kg' }, null]);
    expect(r.best).toBeNull();
    expect(r.rows[0]).toEqual({ value: 1, per: 'kg', extraPct: null });
  });
  it('unità di tipo diverso non si confrontano', () => {
    const r = comparePrices([
      { price: 1, quantity: 1, unit: 'kg' },
      { price: 1, quantity: 1, unit: 'l' },
    ]);
    expect(r.mixed).toBe(true);
    expect(r.best).toBeNull();
    expect(r.rows.map((x) => x?.extraPct)).toEqual([null, null]);
  });
  it('niente righe complete → nessun migliore', () => {
    expect(comparePrices([null, null])).toEqual({ rows: [null, null], best: null, mixed: false });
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
