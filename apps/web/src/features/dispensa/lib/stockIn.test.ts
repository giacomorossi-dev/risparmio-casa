import { describe, expect, test } from 'vitest';

import { effectText, initialChoice, piecesOf, stockInItems } from './stockIn.ts';

const milk = { id: 'p-milk', name: 'Latte', tracking: 'pieces' as const };
const soap = { id: 'p-soap', name: 'Sapone', tracking: 'level' as const };
const products = [milk, soap];
const links = [
  { productKey: 'latte', productId: 'p-milk' },
  { productKey: 'detersivo', productId: 'p-gone' },
];
const bought = (query: string, quantity = 1, name = `${query} in offerta`) => ({
  name,
  query,
  quantity,
});

describe('dalla spesa alla dispensa', () => {
  test('initialChoice: la voce collegata al prodotto del preset, per nome', () => {
    expect(initialChoice(bought('Latte '), links, products)).toEqual({
      kind: 'product',
      id: 'p-milk',
    });
    // Collegata a una voce che non c'è più, o mai collegata: niente.
    expect(initialChoice(bought('detersivo'), links, products)).toEqual({ kind: 'none' });
    expect(initialChoice(bought('pasta'), links, products)).toEqual({ kind: 'none' });
  });

  test('piecesOf: pezzi interi, almeno uno', () => {
    expect(piecesOf(2)).toBe(2);
    expect(piecesOf(0.5)).toBe(1);
    expect(piecesOf(2.4)).toBe(2);
    expect(piecesOf(2.5)).toBe(3);
    // L'API ne accetta al più 999 per acquisto.
    expect(piecesOf(5000)).toBe(999);
  });

  test('effectText: cosa succede alla voce', () => {
    expect(effectText({ kind: 'product', id: 'p-milk' }, products, 2)).toBe('+2 pezzi');
    expect(effectText({ kind: 'product', id: 'p-milk' }, products, 1)).toBe('+1 pezzo');
    expect(effectText({ kind: 'product', id: 'p-soap' }, products, 3)).toBe('→ Tanto');
    expect(effectText({ kind: 'new' }, products, 2)).toBe('voce nuova, +2 pezzi');
    expect(effectText({ kind: 'none' }, products, 2)).toBe('resta fuori');
  });

  test('stockInItems: le righe da mandare, senza quelle lasciate fuori', () => {
    expect(
      stockInItems([
        { bought: bought('latte', 2), choice: { kind: 'product', id: 'p-milk' } },
        { bought: bought('pasta', 1.5), choice: { kind: 'new' } },
        { bought: bought('', 1, 'Biscotti'), choice: { kind: 'new' } },
        { bought: bought('olio'), choice: { kind: 'none' } },
      ]),
    ).toEqual([
      { productKey: 'latte', target: { productId: 'p-milk' }, quantity: 2 },
      { productKey: 'pasta', target: { newName: 'pasta' }, quantity: 2 },
      { productKey: 'Biscotti', target: { newName: 'Biscotti' }, quantity: 1 },
    ]);
  });
});
