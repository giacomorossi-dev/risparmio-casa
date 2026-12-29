import { describe, expect, test } from 'vitest';

import {
  dropGone,
  effectText,
  initialChoice,
  namesake,
  piecesOf,
  stockInItems,
} from './stockIn.ts';

const milk = { id: 'p-milk', name: 'Latte', tracking: 'pieces' as const };
const soap = { id: 'p-soap', name: 'Sapone', tracking: 'level' as const };
const products = [milk, soap];
const links = [
  { productKey: 'latte', productId: 'p-milk', packId: null },
  { productKey: 'detersivo', productId: 'p-gone', packId: null },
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
      packId: null,
    });
    // Collegata a una voce che non c'è più, o mai collegata: niente.
    expect(initialChoice(bought('detersivo'), links, products)).toEqual({ kind: 'none' });
    expect(initialChoice(bought('pasta'), links, products)).toEqual({ kind: 'none' });
  });

  test('initialChoice: senza collegamento, la voce con lo stesso nome', () => {
    expect(initialChoice(bought('SAPÓNE'), [], products)).toEqual({
      kind: 'product',
      id: 'p-soap',
      packId: null,
    });
    // Il collegamento vince sul nome.
    expect(
      initialChoice(
        bought('sapone'),
        [{ productKey: 'sapone', productId: 'p-milk', packId: null }],
        products,
      ),
    ).toEqual({ kind: 'product', id: 'p-milk', packId: null });
  });

  test('namesake: la voce che ha già il nome di una «Nuova voce»', () => {
    expect(namesake(bought(' latte '), products)).toBe(milk);
    expect(namesake(bought('pasta'), products)).toBeUndefined();
  });

  test('dropGone: le scelte di voci sparite tornano a «Non metterlo»', () => {
    const choices = [
      { kind: 'product' as const, id: 'p-milk', packId: null },
      { kind: 'product' as const, id: 'p-gone', packId: null },
      { kind: 'new' as const },
    ];
    expect(dropGone(choices, products)).toEqual({
      choices: [choices[0], { kind: 'none' }, choices[2]],
      gone: [1],
    });
    expect(dropGone(choices.slice(0, 1), products).gone).toEqual([]);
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
    expect(effectText({ kind: 'product', id: 'p-milk', packId: null }, products, 2)).toBe(
      '+2 pezzi',
    );
    expect(effectText({ kind: 'product', id: 'p-milk', packId: null }, products, 1)).toBe(
      '+1 pezzo',
    );
    expect(effectText({ kind: 'product', id: 'p-soap', packId: null }, products, 3)).toBe(
      '→ Tanto',
    );
    expect(effectText({ kind: 'new' }, products, 2)).toBe('prodotto nuovo, +2 pezzi');
    expect(effectText({ kind: 'none' }, products, 2)).toBe('resta fuori');
  });

  test('stockInItems: le righe da mandare, senza quelle lasciate fuori', () => {
    expect(
      stockInItems([
        { bought: bought('latte', 2), choice: { kind: 'product', id: 'p-milk', packId: null } },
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

  test('stockInItems: nomi che l’API accetta', () => {
    const long = 'a'.repeat(150);
    const [item] = stockInItems([{ bought: bought(long), choice: { kind: 'new' } }]);
    // Al più 120 caratteri, come vuole l'API per il nome di una voce.
    expect(item?.target).toEqual({ newName: 'a'.repeat(120) });
    expect(item?.productKey).toBe('a'.repeat(120));
    // Un prodotto del preset senza lettere né cifre: vale il nome dell'offerta.
    const [odd] = stockInItems([{ bought: bought('??', 1, 'Uova'), choice: { kind: 'new' } }]);
    expect(odd).toEqual({ productKey: 'Uova', target: { newName: 'Uova' }, quantity: 1 });
  });
});
