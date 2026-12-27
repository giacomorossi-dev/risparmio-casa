import { describe, expect, it, test } from 'vitest';

import {
  cheapestOption,
  type DispensaMovement,
  type DispensaOption,
  levelOf,
  needsBuying,
  needsCheck,
  stockFromMovements,
  stockLevel,
  stockText,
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

describe('a pezzi o a occhio', () => {
  const pieces = (currentStock: number) => ({
    tracking: 'pieces' as const,
    level: null,
    levelCheckedAt: null,
    currentStock,
  });
  const byEye = (level: number | null, levelCheckedAt: string | null = null) => ({
    tracking: 'level' as const,
    level,
    levelCheckedAt,
    currentStock: 0,
  });

  test('stockLevel: a pezzi 0 è finito, 1 è poco, di più basta', () => {
    expect(stockLevel(pieces(0))).toBe(0);
    expect(stockLevel(pieces(-2))).toBe(0);
    expect(stockLevel(pieces(1))).toBe(1);
    expect(stockLevel(pieces(2))).toBeNull();
    expect(stockLevel(byEye(3))).toBe(3);
    expect(stockLevel(byEye(null))).toBeNull();
  });

  test('needsBuying: finito o poco', () => {
    expect(needsBuying(pieces(1))).toBe(true);
    expect(needsBuying(pieces(3))).toBe(false);
    expect(needsBuying(byEye(0))).toBe(true);
    expect(needsBuying(byEye(2))).toBe(false);
    expect(needsBuying(byEye(null))).toBe(false);
  });

  test('needsCheck: a occhio, mai controllato o da più di 3 settimane', () => {
    const now = new Date('2026-12-27T12:00:00Z');
    expect(needsCheck(byEye(2, '2026-12-10T12:00:00Z'), now)).toBe(false);
    expect(needsCheck(byEye(2, '2026-12-06T11:59:00Z'), now)).toBe(true);
    expect(needsCheck(byEye(null), now)).toBe(true);
    expect(needsCheck(pieces(0), now)).toBe(false);
  });

  test('stockText: pezzi o livello in parole', () => {
    expect(stockText(pieces(1))).toBe('1 pezzo');
    expect(stockText(pieces(3))).toBe('3 pezzi');
    expect(stockText(pieces(-1))).toBe('0 pezzi');
    expect(stockText(byEye(3))).toBe('tanto');
    expect(stockText(byEye(0))).toBe('finito');
    expect(stockText(byEye(null))).toBe('livello da scegliere');
  });
});

describe('levelOf', () => {
  test('il livello sulla scala 0–3, anche se arriva fuori', () => {
    expect(levelOf(2)).toBe(2);
    expect(levelOf(7)).toBe(3);
    expect(levelOf(-1)).toBe(0);
    expect(levelOf(1.6)).toBe(2);
    expect(levelOf(null)).toBeNull();
  });
});
