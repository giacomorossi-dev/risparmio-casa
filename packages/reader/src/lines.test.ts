import { describe, expect, it } from 'vitest';
import { parseContext, parseLines, parseReply } from './lines';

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

describe('parseContext', () => {
  it('SPESA / ALTRO / NESSUNO, maiuscole, punteggiatura e markdown', () => {
    expect(parseContext('SPESA')).toBe('groceries');
    expect(parseContext('  **Spesa:** ')).toBe('groceries');
    expect(parseContext('ALTRO')).toBe('other');
    expect(parseContext('altro.')).toBe('other');
    expect(parseContext('NESSUNO')).toBe('none');
    expect(parseContext('AIA Polpettine 320 g | 3,99')).toBeNull();
    expect(parseContext('')).toBeNull();
  });
});

describe('parseReply', () => {
  it('contesto dalla prima riga non vuota, prodotti dalle righe con |', () => {
    expect(parseReply('\nSPESA\nAIA Polpettine 320 g | 3,99\n')).toEqual({
      context: 'groceries',
      products: [{ name: 'AIA Polpettine 320 g', price: 3.99 }],
    });
    expect(parseReply('ALTRO\nLego City | 29,99')).toEqual({
      context: 'other',
      products: [{ name: 'Lego City', price: 29.99 }],
    });
    expect(parseReply('NESSUNO')).toEqual({ context: 'none', products: [] });
  });

  it('prima riga mancante o incomprensibile → spesa, nessun prodotto perso', () => {
    expect(parseReply('AIA Polpettine 320 g | 3,99')).toEqual({
      context: 'groceries',
      products: [{ name: 'AIA Polpettine 320 g', price: 3.99 }],
    });
  });

  it('parola di contesto e poi NESSUNO, senza prodotti → nessuno', () => {
    expect(parseReply('SPESA\nNESSUNO')).toEqual({ context: 'none', products: [] });
    expect(parseReply('ALTRO\nNESSUNO')).toEqual({ context: 'none', products: [] });
    expect(parseReply('**Spesa**\n\nNessuno.')).toEqual({ context: 'none', products: [] });
  });

  it('NESSUNO dopo la parola di contesto, ma con prodotti → vale la parola di contesto', () => {
    expect(parseReply('SPESA\nNESSUNO\nLatte | 1,19')).toEqual({
      context: 'groceries',
      products: [{ name: 'Latte', price: 1.19 }],
    });
  });

  it('"SPESA" e un prodotto sulla stessa riga → spesa, il prodotto resta', () => {
    expect(parseReply('SPESA AIA Polpettine 320 g | 3,99')).toEqual({
      context: 'groceries',
      products: [{ name: 'AIA Polpettine 320 g', price: 3.99 }],
    });
  });
});
