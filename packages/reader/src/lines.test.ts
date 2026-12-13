import { describe, expect, it } from 'vitest';
import { parseLines } from './lines';

describe('parseLines', () => {
  it('righe "nome | prezzo"; NESSUNO e righe senza | si ignorano', () => {
    expect(parseLines('AIA Polpettine di Suino 320 g | 3,99\nNESSUNO\nEcco i prodotti:')).toEqual([
      { name: 'AIA Polpettine di Suino 320 g', price: 3.99 },
    ]);
  });

  it('toglie i segni di elenco in testa', () => {
    expect(parseLines('- A | 1,00\n• B | 1\n1. C | 2.5\n2) D | 3')).toEqual([
      { name: 'A', price: 1 },
      { name: 'B', price: 1 },
      { name: 'C', price: 2.5 },
      { name: 'D', price: 3 },
    ]);
  });

  it('un nome che inizia con un numero resta intero', () => {
    expect(parseLines('7UP 1,5 L | 1,29\n3 Mozzarelle | 2,49')).toEqual([
      { name: '7UP 1,5 L', price: 1.29 },
      { name: '3 Mozzarelle', price: 2.49 },
    ]);
  });

  it('prezzo: "3,9" → 3.9; "€ 2 al pezzo" → 2; "-" → null; nome vuoto → ignorata', () => {
    expect(parseLines('A | 3,9\nB | € 2 al pezzo\nC | -\n | 1,00\n- | 2,00')).toEqual([
      { name: 'A', price: 3.9 },
      { name: 'B', price: 2 },
      { name: 'C', price: null },
    ]);
  });
});
