import { describe, expect, test } from 'vitest';

import { linkedGroup, linkedProduct, neededLevel, pantryText } from './pantry.ts';

const group = (over: Record<string, unknown>) => ({
  id: 'g',
  name: 'x',
  tracking: 'pieces' as const,
  level: null,
  levelCheckedAt: null,
  lowBelow: null,
  fullFrom: null,
  countUnit: null,
  ...over,
});
const item = (over: Record<string, unknown>) => ({
  id: 'p',
  groupId: 'g',
  currentStock: 0,
  packageQty: null,
  unit: null,
  ...over,
});
const milkGroup = group({ id: 'g-milk', name: 'Latte' });
const soapGroup = group({ id: 'g-soap', name: 'Sapone', tracking: 'level', level: 1 });
const milk = item({ id: 'p-milk', groupId: 'g-milk', currentStock: 3 });
const soap = item({ id: 'p-soap', groupId: 'g-soap' });
const pantry = {
  groups: [milkGroup, soapGroup],
  products: [milk, soap],
  links: [
    { productKey: 'latte intero', productId: 'p-milk', packId: null },
    { productKey: 'sapone', productId: 'p-soap', packId: null },
    { productKey: 'pane', productId: 'p-gone', packId: null },
  ],
};

describe('le Offerte e la dispensa', () => {
  test('linkedProduct: la variante collegata al prodotto del preset, per nome', () => {
    // Senza maiuscole né accenti, con gli spazi in più.
    expect(linkedProduct(pantry, ' Latte  INTERO')).toBe(milk);
    expect(linkedProduct(pantry, 'Sapóne')).toBe(soap);
    // Collegato a una variante che non c'è più, o mai collegato.
    expect(linkedProduct(pantry, 'pane')).toBeUndefined();
    expect(linkedProduct(pantry, 'pasta')).toBeUndefined();
  });

  test('linkedGroup: la voce della variante collegata e le sue varianti, lei per prima', () => {
    const piatti = group({ id: 'g-piatti', name: 'Detergente piatti' });
    const svelto = item({ id: 'p-svelto', groupId: 'g-piatti', currentStock: 6 });
    const dexal = item({ id: 'p-dexal', groupId: 'g-piatti', currentStock: 0 });
    const altrove = item({ id: 'p-altrove', groupId: 'g-altrove' });
    const withVariants = {
      groups: [piatti, group({ id: 'g-altrove', name: 'Detergente piatti' })],
      products: [svelto, dexal, altrove],
      links: [{ productKey: 'detergente piatti', productId: 'p-dexal', packId: null }],
    };
    expect(linkedGroup(withVariants, 'Detergente piatti')).toEqual({
      group: piatti,
      variants: [dexal, svelto],
    });
    expect(linkedGroup(withVariants, 'Sale')).toBeUndefined();
  });

  test('pantryText: quanto ce n’è nella voce, a pezzi o a occhio', () => {
    expect(pantryText({ group: milkGroup, variants: [milk] })).toBe('In dispensa: 3 pezzi');
    expect(pantryText({ group: soapGroup, variants: [soap] })).toBe('In dispensa: poco');
    expect(pantryText({ group: group({ tracking: 'level', level: null }), variants: [soap] })).toBe(
      'In dispensa: livello da scegliere',
    );
  });

  test('neededLevel: Terminato o Poco quando è da comprare, se no niente', () => {
    expect(neededLevel({ group: milkGroup, variants: [item({ currentStock: 0 })] })).toBe(0);
    expect(neededLevel({ group: milkGroup, variants: [] })).toBe(0);
    expect(neededLevel({ group: milkGroup, variants: [item({ currentStock: 1 })] })).toBe(1);
    expect(neededLevel({ group: milkGroup, variants: [milk] })).toBeNull();
    // A occhio vale il livello del prodotto.
    expect(neededLevel({ group: soapGroup, variants: [soap] })).toBe(1);
    expect(neededLevel({ group: { ...soapGroup, level: 0 }, variants: [soap] })).toBe(0);
    expect(neededLevel({ group: { ...soapGroup, level: 2 }, variants: [soap] })).toBeNull();
    expect(neededLevel({ group: { ...soapGroup, level: 3 }, variants: [soap] })).toBeNull();
  });

  test('pantryText con più varianti: le conta insieme e dice quante sono', () => {
    const piatti = group({ name: 'Detergente piatti', lowBelow: 4, fullFrom: 5, countUnit: 'l' });
    const liters = (currentStock: number, packageQty = 1) =>
      item({ currentStock, packageQty, unit: 'Litro' });
    expect(pantryText({ group: piatti, variants: [liters(3), liters(1), liters(1, 0.5)] })).toBe(
      'In dispensa: 5 pezzi · 4,5 litri · medio (3 marche)',
    );
  });
});
