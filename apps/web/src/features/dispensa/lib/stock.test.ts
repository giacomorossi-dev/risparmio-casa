import { describe, expect, it } from 'vitest';

import {
  cheapestOption,
  type DispensaMovement,
  type DispensaOption,
  isLowStock,
  stockFromMovements,
  unitPrice,
} from './stock.ts';

const option = (over: Partial<DispensaOption>): DispensaOption => ({
  id: '00000000-0000-0000-0000-000000000000',
  productId: '00000000-0000-0000-0000-000000000001',
  brand: null,
  storeId: null,
  packageQty: 1,
  packagePrice: null,
  unitPrice: null,
  quality: null,
  note: null,
  ...over,
});

const movement = (type: 'add' | 'remove', quantity: number): DispensaMovement => ({
  id: '00000000-0000-0000-0000-00000000000a',
  productId: '00000000-0000-0000-0000-000000000001',
  type,
  quantity,
  occurredAt: '2026-01-01T00:00:00.000Z',
  storeId: null,
  optionId: null,
  createdAt: '2026-01-01T00:00:00.000Z',
});

describe('unitPrice', () => {
  it('divide il prezzo confezione per la quantità (come la colonna CSV)', () => {
    expect(unitPrice({ packagePrice: 2.97, packageQty: 3 })).toBeCloseTo(0.99, 5);
    expect(unitPrice({ packagePrice: 1.79, packageQty: 3 })).toBeCloseTo(0.5966667, 5);
  });

  it('torna null senza prezzo o con quantità non valida', () => {
    expect(unitPrice({ packagePrice: null, packageQty: 3 })).toBeNull();
    expect(unitPrice({ packagePrice: 5, packageQty: 0 })).toBeNull();
  });
});

describe('cheapestOption', () => {
  it('sceglie il minor €/unità ignorando le opzioni senza prezzo', () => {
    const svelto = option({ brand: 'Svelto', packageQty: 3, packagePrice: 2.97 });
    const dexal = option({ brand: 'Dexal', packageQty: 3, packagePrice: 1.79 });
    const senzaPrezzo = option({ brand: 'X', packageQty: 1, packagePrice: null });
    expect(cheapestOption([svelto, dexal, senzaPrezzo])?.brand).toBe('Dexal');
  });

  it('torna null se nessuna opzione ha prezzo', () => {
    expect(cheapestOption([option({}), option({})])).toBeNull();
    expect(cheapestOption([])).toBeNull();
  });
});

describe('stockFromMovements', () => {
  it('somma i carichi e sottrae gli scarichi', () => {
    expect(stockFromMovements([movement('add', 6), movement('remove', 2)])).toBe(4);
    expect(stockFromMovements([])).toBe(0);
  });
});

describe('isLowStock', () => {
  it('vero a 0 o sotto soglia', () => {
    expect(isLowStock(0)).toBe(true);
    expect(isLowStock(1)).toBe(true);
    expect(isLowStock(2)).toBe(false);
    expect(isLowStock(3, 5)).toBe(true);
  });
});
