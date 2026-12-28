import { describe, expect, test } from 'vitest';

import { linkedGroup, linkedProduct, pantryText } from './pantry.ts';

const item = (over: Record<string, unknown>) => ({
  id: 'p',
  name: 'x',
  tracking: 'pieces' as const,
  level: null,
  levelCheckedAt: null,
  currentStock: 0,
  sectionId: null,
  ...over,
});
const milk = item({ id: 'p-milk', name: 'Latte', currentStock: 3 });
const soap = item({ id: 'p-soap', name: 'Sapone', tracking: 'level', level: 1 });
const pantry = {
  products: [milk, soap],
  links: [
    { productKey: 'latte intero', productId: 'p-milk' },
    { productKey: 'sapone', productId: 'p-soap' },
    { productKey: 'pane', productId: 'p-gone' },
  ],
};

describe('le Offerte e la dispensa', () => {
  test('linkedProduct: la voce collegata al prodotto del preset, per nome', () => {
    // Senza maiuscole né accenti, con gli spazi in più.
    expect(linkedProduct(pantry, ' Latte  INTERO')).toBe(milk);
    expect(linkedProduct(pantry, 'Sapóne')).toBe(soap);
    // Collegato a una voce che non c'è più, o mai collegato.
    expect(linkedProduct(pantry, 'pane')).toBeUndefined();
    expect(linkedProduct(pantry, 'pasta')).toBeUndefined();
  });

  test('pantryText: quanto ce n’è, a pezzi o a occhio', () => {
    expect(pantryText([milk])).toBe('In dispensa: 3 pezzi');
    expect(pantryText([item({ currentStock: 1 })])).toBe('In dispensa: 1 pezzo');
    expect(pantryText([soap])).toBe('In dispensa: poco');
    expect(pantryText([item({ tracking: 'level', level: null })])).toBe(
      'In dispensa: livello da scegliere',
    );
  });

  test('linkedGroup: la voce collegata e le sue alternative, lei per prima', () => {
    const svelto = item({ id: 'p-svelto', name: 'Detergente piatti', currentStock: 6 });
    const dexal = item({ id: 'p-dexal', name: 'Detergente piatti', currentStock: 0 });
    const altrove = item({ id: 'p-altrove', name: 'Detergente piatti', sectionId: 'bagno' });
    const withAlternatives = {
      products: [svelto, dexal, altrove],
      links: [{ productKey: 'detergente piatti', productId: 'p-dexal' }],
    };
    expect(linkedGroup(withAlternatives, 'Detergente piatti')).toEqual([dexal, svelto]);
    expect(linkedGroup(withAlternatives, 'Sale')).toBeUndefined();
  });

  test('pantryText con le alternative: le conta insieme e dice quante sono', () => {
    const six = item({ currentStock: 6 });
    const none = item({ currentStock: 0 });
    expect(pantryText([none, six])).toBe('In dispensa: 6 pezzi (2 prodotti)');
    expect(pantryText([soap, item({ tracking: 'level', level: 3 })])).toBe(
      'In dispensa: tanto (2 prodotti)',
    );
    expect(pantryText([item({ currentStock: 1 }), soap])).toBe(
      'In dispensa: 1 pezzo e poco (2 prodotti)',
    );
  });
});
