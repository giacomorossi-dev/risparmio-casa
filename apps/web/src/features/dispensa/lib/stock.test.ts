import { describe, expect, it, test } from 'vitest';

import {
  cheapestIds,
  type DispensaMovement,
  type DispensaProduct,
  type DispensaSection,
  euro,
  levelOf,
  needsBuying,
  needsCheck,
  productLabel,
  productTitle,
  sectionGroups,
  sizeText,
  stockFromMovements,
  stockLevel,
  stockText,
  unitPrice,
  unitPriceText,
} from './stock.ts';

let nextId = 0;
const product = (over: Partial<DispensaProduct> & { name: string }): DispensaProduct => {
  nextId += 1;
  const packageQty = over.packageQty ?? null;
  const packagePrice = over.packagePrice ?? null;
  return {
    id: `00000000-0000-4000-8000-${String(nextId).padStart(12, '0')}`,
    brand: null,
    packageQty,
    unit: null,
    packagePrice,
    unitPrice: packagePrice !== null && packageQty ? packagePrice / packageQty : null,
    storeId: null,
    choice: null,
    note: null,
    sectionId: null,
    imageUrl: null,
    currentStock: 0,
    tracking: 'pieces',
    level: null,
    levelCheckedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...over,
  };
};

const section = (id: string, name: string): DispensaSection => ({
  id,
  name,
  createdAt: '2026-01-01T00:00:00.000Z',
});

const movement = (type: 'add' | 'remove', quantity: number): DispensaMovement => ({
  id: '00000000-0000-0000-0000-00000000000a',
  productId: '00000000-0000-0000-0000-000000000001',
  type,
  quantity,
  occurredAt: '2026-01-01T00:00:00.000Z',
  storeId: null,
  createdAt: '2026-01-01T00:00:00.000Z',
});

describe('unitPrice', () => {
  it('divide il prezzo confezione per la quantità (come la colonna del foglio)', () => {
    expect(unitPrice({ packagePrice: 2.97, packageQty: 3 })).toBeCloseTo(0.99, 5);
    expect(unitPrice({ packagePrice: 1.79, packageQty: 3 })).toBeCloseTo(0.5966667, 5);
  });

  it('torna null senza prezzo o con quantità mancante o zero', () => {
    expect(unitPrice({ packagePrice: null, packageQty: 3 })).toBeNull();
    expect(unitPrice({ packagePrice: 5, packageQty: null })).toBeNull();
    expect(unitPrice({ packagePrice: 5, packageQty: 0 })).toBeNull();
  });
});

describe('come si chiama un prodotto', () => {
  test('productTitle: marca e nome; senza marca il nome', () => {
    expect(productTitle({ brand: 'Svelto', name: 'Detergente piatti' })).toBe(
      'Svelto Detergente piatti',
    );
    expect(productTitle({ brand: null, name: 'Scottex' })).toBe('Scottex');
  });

  test('sizeText: quantità e unità, quello che c’è', () => {
    expect(sizeText({ packageQty: 3, unit: 'Litro' })).toBe('3 Litro');
    expect(sizeText({ packageQty: 0.94, unit: 'Litro' })).toBe('0,94 Litro');
    expect(sizeText({ packageQty: null, unit: 'Litro' })).toBe('Litro');
    expect(sizeText({ packageQty: 3, unit: null })).toBe('3');
    expect(sizeText({ packageQty: null, unit: null })).toBe('');
  });

  test('productLabel: titolo · confezione, senza confezione il solo titolo', () => {
    expect(
      productLabel({ brand: 'Svelto', name: 'Detergente piatti', packageQty: 3, unit: 'Litro' }),
    ).toBe('Svelto Detergente piatti · 3 Litro');
    expect(productLabel({ brand: null, name: 'Scottex', packageQty: null, unit: null })).toBe(
      'Scottex',
    );
  });
});

describe('prezzi', () => {
  test('euro: due decimali, tre sotto 0,10 €', () => {
    expect(euro(2.97)).toBe('2,97 €');
    expect(euro(0.04125)).toBe('0,041 €');
  });

  test('unitPriceText: «0,99 €/Litro», null senza unità o senza prezzo unitario', () => {
    expect(unitPriceText({ packagePrice: 2.97, packageQty: 3, unit: 'Litro' })).toBe(
      '0,99 €/Litro',
    );
    expect(unitPriceText({ packagePrice: 2.97, packageQty: 3, unit: null })).toBeNull();
    expect(unitPriceText({ packagePrice: null, packageQty: 3, unit: 'Litro' })).toBeNull();
  });

  test('cheapestIds: il prezzo unitario più basso tra prodotti con lo stesso nome e unità', () => {
    const svelto = product({
      name: 'Detergente piatti',
      brand: 'Svelto',
      packageQty: 3,
      unit: 'Litro',
      packagePrice: 2.97,
    });
    const dexal = product({
      name: 'detergente PIATTI',
      brand: 'Dexal',
      packageQty: 3,
      unit: 'litro',
      packagePrice: 1.79,
    });
    const senzaPrezzo = product({ name: 'Detergente piatti', packageQty: 1, unit: 'Litro' });
    expect([...cheapestIds([svelto, dexal, senzaPrezzo])]).toEqual([dexal.id]);
  });

  test('cheapestIds: un prodotto solo, o unità diverse, non si confrontano', () => {
    const solo = product({ name: 'Sale', packageQty: 1, unit: 'Kilo', packagePrice: 1.05 });
    expect(cheapestIds([solo]).size).toBe(0);
    const litro = product({ name: 'Detersivo', packageQty: 1, unit: 'Litro', packagePrice: 4 });
    const lavaggi = product({
      name: 'Detersivo',
      packageQty: 40,
      unit: 'Lavaggio',
      packagePrice: 4,
    });
    expect(cheapestIds([litro, lavaggi]).size).toBe(0);
  });
});

describe('sectionGroups', () => {
  const cucina = section('00000000-0000-4000-8000-0000000000c1', 'Cucina');
  const lavatrice = section('00000000-0000-4000-8000-0000000000c2', 'Lavatrice');
  const bagno = section('00000000-0000-4000-8000-0000000000c3', 'Bagno');

  test('sezioni in ordine alfabetico, anche vuote; «Senza sezione» in fondo e solo se serve', () => {
    const latte = product({ name: 'Latte', sectionId: cucina.id });
    const sciolto = product({ name: 'Sapone' });
    const groups = sectionGroups([latte, sciolto], [lavatrice, cucina, bagno]);
    expect(groups.map((g) => [g.title, g.products.map((p) => p.name)])).toEqual([
      ['Bagno', []],
      ['Cucina', ['Latte']],
      ['Lavatrice', []],
      ['Senza sezione', ['Sapone']],
    ]);
    expect(sectionGroups([latte], [cucina]).map((g) => g.title)).toEqual(['Cucina']);
  });

  test('un prodotto con una sezione che non c’è più va in «Senza sezione»', () => {
    const perso = product({ name: 'Riso', sectionId: '00000000-0000-4000-8000-0000000000ff' });
    expect(sectionGroups([perso], []).map((g) => g.title)).toEqual(['Senza sezione']);
  });

  test('dentro: nome, poi ⭐ prima di 💸 prima di nessuna, poi marca, poi quantità', () => {
    const rows = [
      product({ name: 'Detersivo', brand: 'Zeta', sectionId: cucina.id }),
      product({ name: 'Detersivo', brand: 'Dexal', choice: 'saving', sectionId: cucina.id }),
      product({ name: 'Brillantante', brand: 'Finish', sectionId: cucina.id }),
      product({
        name: 'Detersivo',
        brand: 'Finish',
        choice: 'quality',
        packageQty: 2,
        sectionId: cucina.id,
      }),
      product({
        name: 'Detersivo',
        brand: 'Finish',
        choice: 'quality',
        packageQty: 1,
        sectionId: cucina.id,
      }),
      product({ name: 'Detersivo', brand: 'Alfa', sectionId: cucina.id }),
    ];
    const [group] = sectionGroups(rows, [cucina]);
    expect(group?.products.map((p) => `${p.name} ${p.brand} ${p.packageQty ?? ''}`.trim())).toEqual(
      [
        'Brillantante Finish',
        'Detersivo Finish 1',
        'Detersivo Finish 2',
        'Detersivo Dexal',
        'Detersivo Alfa',
        'Detersivo Zeta',
      ],
    );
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
