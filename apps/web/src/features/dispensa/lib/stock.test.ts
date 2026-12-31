import { describe, expect, it, test } from 'vitest';

import {
  brandText,
  cheapestPackIds,
  type DispensaGroup,
  type DispensaMovement,
  type DispensaProduct,
  type DispensaSection,
  type DispensaShow,
  euro,
  groupSections,
  groupSummary,
  isShown,
  levelOf,
  marcheText,
  matchesSearch,
  neededGroupIds,
  needsCheck,
  packDetails,
  packLabel,
  packName,
  piecePriceText,
  productLabel,
  productTitle,
  sizeText,
  stockFromMovements,
  unitPrice,
  unitPriceText,
  variantsOf,
} from './stock.ts';

let nextId = 0;
/** Prezzo di comodo: diventa la sua confezione singola. */
type ProductOver = Partial<DispensaProduct> & {
  name?: string;
  packagePrice?: number | null;
};
const product = ({ packagePrice = null, ...over }: ProductOver): DispensaProduct => {
  nextId += 1;
  const id = `00000000-0000-4000-8000-${String(nextId).padStart(12, '0')}`;
  const packageQty = over.packageQty ?? null;
  return {
    id,
    groupId: '00000000-0000-4000-8000-0000000000a0',
    name: 'Prodotto',
    brand: null,
    variantName: null,
    packageQty,
    unit: null,
    // La confezione ha lo stesso id della marca: «più conveniente» la si riconosce così.
    packs: [
      {
        id,
        pieces: 1,
        price: packagePrice,
        unitPrice: packagePrice !== null && packageQty ? packagePrice / packageQty : null,
      },
    ],
    choice: null,
    note: null,
    sectionId: null,
    imageUrl: null,
    currentStock: 0,
    tracking: 'pieces',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...over,
  };
};

const group = (over: Partial<DispensaGroup> & { name: string }): DispensaGroup => {
  nextId += 1;
  return {
    id: `00000000-0000-4000-8000-${String(nextId).padStart(12, '0')}`,
    sectionId: null,
    tracking: 'pieces',
    level: null,
    levelCheckedAt: null,
    lowBelow: null,
    fullFrom: null,
    countUnit: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...over,
  };
};

/** Una variante della voce, con la scorta e la confezione. */
const variant = (g: DispensaGroup, over: ProductOver = {}): DispensaProduct =>
  product({ groupId: g.id, name: g.name, sectionId: g.sectionId, ...over });

const section = (id: string, name: string, position = 0): DispensaSection => ({
  id,
  name,
  icon: 'package',
  color: 'grigio',
  position,
  createdAt: '2026-01-01T00:00:00.000Z',
});

const movement = (type: 'add' | 'remove', quantity: number): DispensaMovement => ({
  id: '00000000-0000-0000-0000-00000000000a',
  productId: '00000000-0000-0000-0000-000000000001',
  type,
  quantity,
  occurredAt: '2026-01-01T00:00:00.000Z',
  store: null,
  createdAt: '2026-01-01T00:00:00.000Z',
});

describe('unitPrice', () => {
  it('divide il prezzo confezione per la quantità (come la colonna del foglio)', () => {
    expect(unitPrice({ packageQty: 3 }, { price: 2.97, pieces: 1 })).toBeCloseTo(0.99, 5);
    expect(unitPrice({ packageQty: 3 }, { price: 1.79, pieces: 1 })).toBeCloseTo(0.5966667, 5);
  });

  it('torna null senza prezzo o con quantità mancante o zero', () => {
    expect(unitPrice({ packageQty: 3 }, { price: null, pieces: 1 })).toBeNull();
    expect(unitPrice({ packageQty: null }, { price: 5, pieces: 1 })).toBeNull();
    expect(unitPrice({ packageQty: 0 }, { price: 5, pieces: 1 })).toBeNull();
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

describe('il nome della marca', () => {
  const maxi = {
    brand: 'Svelto',
    variantName: 'Maxipacco',
    name: 'Detergente piatti',
    packageQty: 1,
    unit: 'Litro',
  };

  test('brandText: marca e nome, quello che c’è', () => {
    expect(brandText(maxi)).toBe('Svelto Maxipacco');
    expect(brandText({ brand: null, variantName: 'Ricarica' })).toBe('Ricarica');
    expect(brandText({ brand: 'Svelto', variantName: null })).toBe('Svelto');
    expect(brandText({ brand: null })).toBe('');
  });

  test('productTitle e productLabel col nome', () => {
    expect(productTitle(maxi)).toBe('Svelto Maxipacco Detergente piatti');
    expect(productLabel(maxi)).toBe('Svelto Maxipacco Detergente piatti · 1 Litro');
  });

  test('marcheText: lo stesso marchio con nomi diversi, e due volte lo stesso con la quantità', () => {
    expect(
      marcheText([
        product({ brand: 'Svelto', packageQty: 1, unit: 'Litro' }),
        product({ brand: 'Svelto', variantName: 'Maxipacco', packageQty: 1, unit: 'Litro' }),
      ]),
    ).toBe('2 marche: Svelto, Svelto Maxipacco');
    expect(
      marcheText([
        product({ brand: 'Svelto', variantName: 'Limone', packageQty: 0.5, unit: 'Litro' }),
        product({ brand: 'Svelto', variantName: 'Limone', packageQty: 1, unit: 'Litro' }),
      ]),
    ).toBe('2 marche: Svelto Limone 0,5 Litro, Svelto Limone 1 Litro');
    expect(marcheText([product({ brand: 'Svelto', variantName: 'Maxipacco' })])).toBe(
      'Svelto Maxipacco',
    );
  });

  test('variantsOf: ⭐ prima, poi marca, poi nome, poi quantità', () => {
    const g = group({ name: 'Detergente piatti' });
    const products = [
      variant(g, { brand: 'Svelto', variantName: 'Ricarica', packageQty: 1 }),
      variant(g, { brand: 'Svelto', packageQty: 2 }),
      variant(g, { brand: 'Svelto', packageQty: 1 }),
      variant(g, { brand: 'Dexal', packageQty: 1 }),
      variant(g, { brand: 'Svelto', variantName: 'Maxipacco', packageQty: 1 }),
      variant(g, { brand: 'Nelsen', choice: 'quality' }),
    ];
    expect(variantsOf(g.id, products).map((p) => `${brandText(p)} ${p.packageQty ?? ''}`)).toEqual([
      'Nelsen ',
      'Dexal 1',
      'Svelto 1',
      'Svelto 2',
      'Svelto Maxipacco 1',
      'Svelto Ricarica 1',
    ]);
  });

  test('matchesSearch trova anche il nome', () => {
    const g = group({ name: 'Detergente piatti' });
    const row = { group: g, variants: [variant(g, { brand: 'Svelto', variantName: 'Maxipacco' })] };
    expect(matchesSearch(row, 'maxipacco')).toBe(true);
    expect(matchesSearch(row, 'svelto maxi')).toBe(true);
  });
});

describe('le confezioni', () => {
  test('packName: «Singola», «Pacco da 6»', () => {
    expect(packName({ pieces: 1 })).toBe('Singola');
    expect(packName({ pieces: 6 })).toBe('Pacco da 6');
  });

  test('unitPrice: il prezzo diviso per quantità di un pezzo × pezzi', () => {
    // 2,10 € per 6 bottiglie da 1 l.
    expect(unitPrice({ packageQty: 1 }, { price: 2.1, pieces: 6 })).toBeCloseTo(0.35, 6);
    expect(unitPrice({ packageQty: 0.5 }, { price: 3, pieces: 2 })).toBeCloseTo(3, 6);
    expect(unitPrice({ packageQty: 1 }, { price: null, pieces: 6 })).toBeNull();
  });

  test('piecePriceText: quanto costa un pezzo, solo dove dice qualcosa', () => {
    expect(piecePriceText({ packageQty: 0.5 }, { price: 2.1, pieces: 6 })).toBe('0,35 € al pezzo');
    expect(piecePriceText({ packageQty: null }, { price: 2.1, pieces: 6 })).toBe('0,35 € al pezzo');
    // Un pezzo solo, nessun prezzo, o un pezzo che è proprio un'unità: niente.
    expect(piecePriceText({ packageQty: 0.5 }, { price: 2.1, pieces: 1 })).toBeNull();
    expect(piecePriceText({ packageQty: 0.5 }, { price: null, pieces: 6 })).toBeNull();
    expect(piecePriceText({ packageQty: 1 }, { price: 2.1, pieces: 6 })).toBeNull();
  });

  test('packLabel e packDetails', () => {
    expect(packLabel({ pieces: 6, price: 2.1 })).toBe('Pacco da 6 · 2,10 €');
    expect(packLabel({ pieces: 1, price: null })).toBe('Singola');
    expect(packDetails({ packageQty: 0.5, unit: 'Litro' }, { pieces: 6, price: 2.1 })).toEqual([
      '0,35 € al pezzo',
      '0,70 €/Litro',
    ]);
    expect(packDetails({ packageQty: 1, unit: 'Litro' }, { pieces: 6, price: 2.1 })).toEqual([
      '0,35 €/Litro',
    ]);
    expect(packDetails({ packageQty: 1, unit: null }, { pieces: 1, price: null })).toEqual([]);
  });

  test('cheapestPackIds: il pacco della marca cara può essere il più conveniente', () => {
    const piatti = group({ name: 'Detergente piatti' });
    const svelto = variant(piatti, { brand: 'Svelto', packageQty: 1, unit: 'Litro' });
    svelto.packs = [
      { id: 'svelto-1', pieces: 1, price: 1.5, unitPrice: 1.5 },
      { id: 'svelto-6', pieces: 6, price: 4.8, unitPrice: 0.8 },
    ];
    const dexal = variant(piatti, { brand: 'Dexal', packageQty: 1, unit: 'Litro' });
    dexal.packs = [{ id: 'dexal-1', pieces: 1, price: 0.9, unitPrice: 0.9 }];
    expect(cheapestPackIds([svelto, dexal])).toEqual(new Set(['svelto-6']));
    // Due confezioni della stessa marca bastano per confrontare.
    expect(cheapestPackIds([svelto])).toEqual(new Set(['svelto-6']));
  });
});

describe('prezzi', () => {
  test('euro: due decimali, tre sotto 0,10 €', () => {
    expect(euro(2.97)).toBe('2,97 €');
    expect(euro(0.04125)).toBe('0,041 €');
  });

  test('euro: zero è «0,00 €», non «0,000 €»', () => {
    expect(euro(0)).toBe('0,00 €');
  });

  test('unitPriceText: «0,99 €/Litro», null senza unità o senza prezzo unitario', () => {
    expect(unitPriceText({ packageQty: 3, unit: 'Litro' }, { price: 2.97, pieces: 1 })).toBe(
      '0,99 €/Litro',
    );
    expect(unitPriceText({ packageQty: 3, unit: null }, { price: 2.97, pieces: 1 })).toBeNull();
    expect(unitPriceText({ packageQty: 3, unit: 'Litro' }, { price: null, pieces: 1 })).toBeNull();
  });

  test('cheapestPackIds: il prezzo unitario più basso tra le varianti della voce con la stessa unità', () => {
    const piatti = group({ name: 'Detergente piatti' });
    const svelto = variant(piatti, {
      brand: 'Svelto',
      packageQty: 3,
      unit: 'Litro',
      packagePrice: 2.97,
    });
    const dexal = variant(piatti, {
      brand: 'Dexal',
      packageQty: 3,
      unit: 'litro',
      packagePrice: 1.79,
    });
    const senzaPrezzo = variant(piatti, { packageQty: 1, unit: 'Litro' });
    // Un'altra voce, anche con lo stesso nome, non si confronta.
    const altrove = product({
      groupId: '00000000-0000-4000-8000-0000000000ee',
      name: 'Detergente piatti',
      packageQty: 1,
      unit: 'Litro',
      packagePrice: 0.1,
    });
    expect([...cheapestPackIds([svelto, dexal, senzaPrezzo, altrove])]).toEqual([dexal.id]);
  });

  test('cheapestPackIds: un prodotto solo, o unità diverse, non si confrontano', () => {
    const solo = product({ packageQty: 1, unit: 'Kilo', packagePrice: 1.05 });
    expect(cheapestPackIds([solo]).size).toBe(0);
    const litro = product({ packageQty: 1, unit: 'Litro', packagePrice: 4 });
    const lavaggi = product({
      packageQty: 40,
      unit: 'Lavaggio',
      packagePrice: 4,
    });
    expect(cheapestPackIds([litro, lavaggi]).size).toBe(0);
  });

  test('cheapestPackIds: a pari prezzo (come si legge) li segna tutti, e nessuno se sono tutti uguali', () => {
    const at = (brand: string, packagePrice: number, packageQty = 1) =>
      product({ brand, packageQty, unit: 'Kilo', packagePrice });
    const a = at('A', 1);
    const b = at('B', 2, 2); // 1 €/Kilo anche lui
    const c = at('C', 2);
    expect(cheapestPackIds([a, b, c])).toEqual(new Set([a.id, b.id]));
    expect(cheapestPackIds([a, b]).size).toBe(0);
    // 0,994 e 0,991 si leggono tutti e due «0,99 €»: pari.
    expect(cheapestPackIds([at('D', 0.994), at('E', 0.991)]).size).toBe(0);
    // Un omaggio è il più conveniente.
    const gift = at('F', 0);
    expect(cheapestPackIds([a, gift])).toEqual(new Set([gift.id]));
  });
});

describe('groupSections', () => {
  const cucina = section('00000000-0000-4000-8000-0000000000c1', 'Cucina', 1);
  const lavatrice = section('00000000-0000-4000-8000-0000000000c2', 'Lavatrice', 0);
  const bagno = section('00000000-0000-4000-8000-0000000000c3', 'Bagno', 2);

  test('categorie nell’ordine scelto, anche vuote; «Senza categoria» in fondo e solo se serve', () => {
    const latte = group({ name: 'Latte', sectionId: cucina.id });
    const sapone = group({ name: 'Sapone' });
    const sections = groupSections([latte, sapone], [], [cucina, bagno, lavatrice]);
    expect(sections.map((s) => [s.title, s.rows.map((r) => r.group.name)])).toEqual([
      ['Lavatrice', []],
      ['Cucina', ['Latte']],
      ['Bagno', []],
      ['Senza categoria', ['Sapone']],
    ]);
    expect(sections.map((s) => s.section?.id ?? null)).toEqual([
      lavatrice.id,
      cucina.id,
      bagno.id,
      null,
    ]);
    expect(groupSections([latte], [], [cucina]).map((s) => s.title)).toEqual(['Cucina']);
  });

  test('un prodotto con una categoria che non c’è più va in «Senza categoria»', () => {
    const perso = group({ name: 'Riso', sectionId: '00000000-0000-4000-8000-0000000000ff' });
    expect(groupSections([perso], [], []).map((s) => s.title)).toEqual(['Senza categoria']);
  });

  test('voci per nome; dentro le varianti ⭐ prima di 💸 prima di nessuna, poi marca, poi quantità', () => {
    const detersivo = group({ name: 'Detersivo', sectionId: cucina.id });
    const brillantante = group({ name: 'Brillantante', sectionId: cucina.id });
    const vuota = group({ name: 'Ammorbidente', sectionId: cucina.id });
    const rows = [
      variant(detersivo, { brand: 'Zeta' }),
      variant(detersivo, { brand: 'Dexal', choice: 'saving' }),
      variant(brillantante, { brand: 'Finish' }),
      variant(detersivo, { brand: 'Finish', choice: 'quality', packageQty: 2 }),
      variant(detersivo, { brand: 'Finish', choice: 'quality', packageQty: 1 }),
      variant(detersivo, { brand: 'Alfa' }),
    ];
    const [cucinaRows] = groupSections([detersivo, brillantante, vuota], rows, [cucina]);
    expect(
      cucinaRows?.rows.map((r) => [
        r.group.name,
        r.variants.map((p) => `${p.brand} ${p.packageQty ?? ''}`.trim()),
      ]),
    ).toEqual([
      ['Ammorbidente', []],
      ['Brillantante', ['Finish']],
      ['Detersivo', ['Finish 1', 'Finish 2', 'Dexal', 'Alfa', 'Zeta']],
    ]);
    expect(variantsOf(detersivo.id, rows).map((p) => p.brand)).toEqual([
      'Finish',
      'Finish',
      'Dexal',
      'Alfa',
      'Zeta',
    ]);
  });
});

describe('quanto ce n’è in una voce', () => {
  test('l’esempio del design: 3 × 1 l, 1 × 1 l e 1 × 500 ml fanno 4,5 litri, medio con 4 e 5', () => {
    const piatti = group({ name: 'Detergente piatti', lowBelow: 4, fullFrom: 5, countUnit: 'l' });
    const variants = [
      variant(piatti, { brand: 'Svelto', packageQty: 1, unit: 'Litro', currentStock: 3 }),
      variant(piatti, { brand: 'Dexal', packageQty: 1, unit: 'Litro', currentStock: 1 }),
      variant(piatti, { brand: 'Svelto', packageQty: 500, unit: 'ml', currentStock: 1 }),
    ];
    expect(groupSummary(piatti, variants)).toEqual({
      level: 2,
      pieces: 5,
      amount: 4.5,
      needed: false,
      text: '5 pezzi · 4,5 litri · medio',
      total: '5 pezzi · 4,5 litri',
    });
  });

  test('le soglie in litri: sotto la prima poco (ti serve), dalla seconda tanto', () => {
    const piatti = group({ name: 'Detergente piatti', lowBelow: 4, fullFrom: 5, countUnit: 'l' });
    const liters = (n: number) =>
      groupSummary(piatti, [variant(piatti, { packageQty: 1, unit: 'Litro', currentStock: n })]);
    expect(liters(3)).toMatchObject({ level: 1, needed: true });
    expect(liters(4)).toMatchObject({ level: 2, needed: false });
    expect(liters(5)).toMatchObject({ level: 3, needed: false, text: '5 pezzi · 5 litri · tanto' });
    expect(liters(0)).toMatchObject({
      level: 0,
      needed: true,
      text: '0 pezzi · 0 litri · terminato',
    });
  });

  test('senza soglie come prima: 1 pezzo o meno in tutto ti serve, di più basta', () => {
    const sale = group({ name: 'Sale' });
    const at = (...stocks: number[]) =>
      groupSummary(
        sale,
        stocks.map((currentStock) => variant(sale, { currentStock })),
      );
    expect(at(0, 0)).toMatchObject({ level: 0, needed: true, text: '0 pezzi · terminato' });
    expect(at(1, 0)).toMatchObject({ level: 1, needed: true, text: '1 pezzo · poco' });
    // Dexal a 0 non serve se lo Svelto ne ha 6; due a un pezzo fanno 2 pezzi.
    expect(at(6, 0)).toMatchObject({ level: null, needed: false, text: '6 pezzi' });
    expect(at(1, 1)).toMatchObject({ level: null, needed: false, amount: null });
    // Una voce senza varianti non ha niente: finita.
    expect(at()).toMatchObject({ level: 0, pieces: 0, needed: true });
  });

  test('le soglie in pezzi, senza unità: «poco sotto 3» con 2 pezzi ti serve', () => {
    const uova = group({ name: 'Uova', lowBelow: 3, fullFrom: 6 });
    const at = (currentStock: number) => groupSummary(uova, [variant(uova, { currentStock })]);
    expect(at(2)).toMatchObject({ level: 1, needed: true, amount: null });
    expect(at(4)).toMatchObject({ level: 2, text: '4 pezzi · medio' });
    expect(at(6)).toMatchObject({ level: 3 });
  });

  test('una confezione che non si converte conta nei pezzi, non nella quantità', () => {
    const guanti = group({ name: 'Guanti', countUnit: 'l', lowBelow: 1 });
    const summary = groupSummary(guanti, [
      variant(guanti, { packageQty: 1, unit: 'Pacco da 100', currentStock: 2 }),
      variant(guanti, { packageQty: 0.5, unit: 'Litro', currentStock: 3 }),
      variant(guanti, { packageQty: null, unit: 'Litro', currentStock: 1 }),
    ]);
    expect(summary).toMatchObject({
      pieces: 6,
      amount: 1.5,
      level: null,
      text: '6 pezzi · almeno 1,5 litri',
    });
  });

  test('pezzi senza misura: il livello si legge dai pezzi, non da una quantità che manca', () => {
    // Nessuna variante si converte: niente «0 rotoli · poco» con 6 pacchi in casa.
    const carta = group({ name: 'Carta igienica', countUnit: 'rotolo', lowBelow: 4 });
    const pacchi = variant(carta, {
      packageQty: 1,
      unit: 'Confezione da 12 500 strappi 2 veli',
      currentStock: 6,
    });
    expect(groupSummary(carta, [pacchi])).toMatchObject({
      pieces: 6,
      level: null,
      needed: false,
      text: '6 pezzi',
    });
    // Solo «Tanto da»: non resta fermo a medio.
    const vuota = group({ name: 'Detersivo', countUnit: 'l', fullFrom: 5 });
    expect(
      groupSummary(vuota, [variant(vuota, { packageQty: null, unit: null, currentStock: 8 })]),
    ).toMatchObject({ level: null, text: '8 pezzi' });
    // Un pezzo solo, senza misura: poco, come senza soglie.
    expect(
      groupSummary(carta, [variant(carta, { packageQty: null, unit: null, currentStock: 1 })]),
    ).toMatchObject({ level: 1, needed: true, text: '1 pezzo · poco' });
  });

  test('in parte senza misura: la quantità è «almeno», e il livello viene dai pezzi', () => {
    const piatti = group({ name: 'Detergente piatti', countUnit: 'l', lowBelow: 3 });
    const summary = groupSummary(piatti, [
      variant(piatti, { packageQty: 1, unit: 'Litro', currentStock: 2 }),
      // Una variante nata da «Metti in dispensa»: senza confezione.
      variant(piatti, { packageQty: null, unit: null, currentStock: 5 }),
    ]);
    expect(summary).toMatchObject({
      pieces: 7,
      amount: 2,
      level: null,
      needed: false,
      text: '7 pezzi · almeno 2 litri',
    });
  });

  test('una variante senza misura ma senza pezzi non cambia il conto', () => {
    const piatti = group({ name: 'Detergente piatti', countUnit: 'l', lowBelow: 2, fullFrom: 5 });
    const summary = groupSummary(piatti, [
      variant(piatti, { packageQty: 1, unit: 'Litro', currentStock: 3 }),
      variant(piatti, { packageQty: null, unit: null, currentStock: 0 }),
    ]);
    expect(summary).toMatchObject({ amount: 3, level: 2, text: '3 pezzi · 3 litri · medio' });
  });

  test('i chili si sommano in chili, le confezioni in grammi comprese', () => {
    const sale = group({ name: 'Sale', countUnit: 'kg', lowBelow: 1 });
    const summary = groupSummary(sale, [
      variant(sale, { packageQty: 1, unit: 'Kilo', currentStock: 1 }),
      variant(sale, { packageQty: 500, unit: 'g', currentStock: 1 }),
    ]);
    expect(summary).toMatchObject({ amount: 1.5, text: '2 pezzi · 1,5 kg' });
  });

  test('a occhio vale il livello della voce, le varianti non contano', () => {
    const detersivo = group({ name: 'Detersivo', tracking: 'level', level: 1 });
    const v = variant(detersivo, { currentStock: 9 });
    expect(groupSummary(detersivo, [v])).toMatchObject({ level: 1, needed: true, text: 'poco' });
    const ignoto = group({ name: 'Sapone', tracking: 'level', level: null });
    expect(groupSummary(ignoto, [])).toMatchObject({
      level: null,
      needed: false,
      text: 'livello da scegliere',
    });
  });

  test('neededGroupIds: le voci che ti servono', () => {
    const sale = group({ name: 'Sale' });
    const olio = group({ name: 'Olio' });
    const products = [variant(sale, { currentStock: 1 }), variant(olio, { currentStock: 4 })];
    expect(neededGroupIds([sale, olio], products)).toEqual(new Set([sale.id]));
  });
});

describe('stockFromMovements', () => {
  it('somma i carichi e sottrae gli scarichi', () => {
    expect(stockFromMovements([movement('add', 6), movement('remove', 2)])).toBe(4);
    expect(stockFromMovements([])).toBe(0);
  });
});

describe('da controllare', () => {
  test('needsCheck: voci a occhio, mai controllate o da più di 3 settimane', () => {
    const now = new Date('2026-12-27T12:00:00Z');
    const byEye = (levelCheckedAt: string | null) =>
      group({ name: 'Detersivo', tracking: 'level', level: 2, levelCheckedAt });
    expect(needsCheck(byEye('2026-12-10T12:00:00Z'), now)).toBe(false);
    expect(needsCheck(byEye('2026-12-06T11:59:00Z'), now)).toBe(true);
    expect(needsCheck(byEye(null), now)).toBe(true);
    expect(needsCheck(group({ name: 'Latte' }), now)).toBe(false);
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

describe('la riga del prodotto', () => {
  test('matchesSearch: nel nome del prodotto o nelle marche, senza maiuscole né accenti', () => {
    const g = group({ name: 'Detergente piatti' });
    const row = {
      group: g,
      variants: [product({ brand: 'Svelto' }), product({ brand: 'Dexal' })],
    };
    expect(matchesSearch(row, 'svelto')).toBe(true);
    expect(matchesSearch(row, '  DETERGENTE ')).toBe(true);
    expect(matchesSearch(row, 'piatti dex')).toBe(false);
    expect(matchesSearch(row, 'lavatrice')).toBe(false);
    expect(matchesSearch(row, '')).toBe(true);
    const caffe = { group: group({ name: 'Caffè' }), variants: [] };
    expect(matchesSearch(caffe, 'caffe')).toBe(true);
    expect(matchesSearch(caffe, 'CAFFÈ')).toBe(true);
  });

  test('marcheText: nessuna, la marca con la confezione, o quante e quali', () => {
    expect(marcheText([])).toBe('Nessuna marca');
    expect(marcheText([product({ brand: 'Svelto', packageQty: 3, unit: 'Litro' })])).toBe(
      'Svelto · 3 Litro',
    );
    expect(marcheText([product({ packageQty: 1, unit: 'Kilo' })])).toBe('1 Kilo');
    expect(marcheText([product({})])).toBe('Una marca');
    expect(marcheText([product({ brand: 'Svelto' }), product({ brand: 'Dexal' })])).toBe(
      '2 marche: Svelto, Dexal',
    );
    // La stessa marca in due confezioni: le si distingue con la confezione.
    expect(
      marcheText([
        product({ brand: 'Granarolo', packageQty: 500, unit: 'ml' }),
        product({ brand: 'Granarolo', packageQty: 1, unit: 'Litro' }),
        product({}),
      ]),
    ).toBe('3 marche: Granarolo 500 ml, Granarolo 1 Litro, senza marca');
  });

  test('groupSummary.total: il totale senza il livello', () => {
    const g = group({ name: 'Latte', countUnit: 'l', lowBelow: 2, fullFrom: 4 });
    const summary = groupSummary(g, [product({ packageQty: 1, unit: 'Litro', currentStock: 3 })]);
    expect(summary.text).toBe('3 pezzi · 3 litri · medio');
    expect(summary.total).toBe('3 pezzi · 3 litri');
    const occhio = groupSummary(group({ name: 'Sale', tracking: 'level', level: 2 }), []);
    expect(occhio.total).toBe('');
  });
});

describe('isShown: ricerca e «Mostra» insieme', () => {
  const now = new Date('2026-12-28T12:00:00Z');
  const piatti = group({ name: 'Detergente piatti' });
  const checked = '2026-12-27T12:00:00Z';
  const rows = [
    {
      group: piatti,
      variants: [
        variant(piatti, { brand: 'Svelto', currentStock: 3 }),
        variant(piatti, { brand: 'Dexal', currentStock: 2 }),
      ],
    },
    { group: group({ name: 'Guanti' }), variants: [] },
    {
      group: group({ name: 'Sale', tracking: 'level', level: 1, levelCheckedAt: checked }),
      variants: [],
    },
    { group: group({ name: 'Miele', tracking: 'level', level: 3 }), variants: [] },
  ];
  const names = (query: string, show: DispensaShow) =>
    rows.filter((r) => isShown(r, { query, show, now })).map((r) => r.group.name);

  test('«Tutti»: quelli che passano la ricerca', () => {
    expect(names('', 'all')).toEqual(['Detergente piatti', 'Guanti', 'Sale', 'Miele']);
    expect(names('dexal', 'all')).toEqual(['Detergente piatti']);
  });

  test('«Da comprare»: terminati o pochi, e solo se passano la ricerca', () => {
    expect(names('', 'needed')).toEqual(['Guanti', 'Sale']);
    expect(names('sale', 'needed')).toEqual(['Sale']);
    expect(names('dexal', 'needed')).toEqual([]);
  });

  test('«Da controllare»: a occhio e non guardati da poco, e solo se passano la ricerca', () => {
    expect(names('', 'check')).toEqual(['Miele']);
    expect(names('guanti', 'check')).toEqual([]);
  });
});
