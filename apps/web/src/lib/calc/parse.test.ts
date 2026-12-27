import { describe, expect, it } from 'vitest';
import { parseNumber, parseQuantity } from './parse.ts';

describe('parseNumber', () => {
  it('virgola o punto decimale', () => {
    expect(parseNumber('1,29')).toBe(1.29);
    expect(parseNumber('0.25')).toBe(0.25);
    expect(parseNumber(' 12 ')).toBe(12);
    expect(parseNumber('-5')).toBe(-5);
  });
  it('simboli di euro e percentuale, spazi', () => {
    expect(parseNumber('1,29 €')).toBe(1.29);
    expect(parseNumber('€ 3,50')).toBe(3.5);
    expect(parseNumber('20%')).toBe(20);
    expect(parseNumber('20 %')).toBe(20);
    expect(parseNumber('1 234,5')).toBe(1234.5);
    expect(parseNumber('1\u00a0234,5')).toBe(1234.5);
  });
  it('punto delle migliaia insieme alla virgola', () => {
    expect(parseNumber('1.234,56')).toBe(1234.56);
    expect(parseNumber('12.345.678,9')).toBe(12345678.9);
  });
  it('vuoto o non numerico → NaN', () => {
    expect(parseNumber('')).toBeNaN();
    expect(parseNumber('  ')).toBeNaN();
    expect(parseNumber('€')).toBeNaN();
    expect(parseNumber('abc')).toBeNaN();
    expect(parseNumber('1,2,3')).toBeNaN();
    expect(parseNumber('1,234.5')).toBeNaN();
  });
});

describe('parseQuantity', () => {
  it('confezioni: 4x125, 4 × 125, 6*1,5', () => {
    expect(parseQuantity('4x125')).toBe(500);
    expect(parseQuantity('4 × 125')).toBe(500);
    expect(parseQuantity('6*1,5')).toBe(9);
    expect(parseQuantity('2 X 0,5')).toBe(1);
  });
  it('un numero solo vale com’è', () => {
    expect(parseQuantity('500')).toBe(500);
    expect(parseQuantity('1,5')).toBe(1.5);
  });
  it('il punto con tre cifre dopo è delle migliaia: «1.500» g sono 1500', () => {
    expect(parseQuantity('1.500')).toBe(1500);
    expect(parseQuantity('4x1.000')).toBe(4000);
    expect(parseQuantity('1.234.567')).toBe(1234567);
    expect(parseQuantity('0.500')).toBe(0.5);
    expect(parseQuantity('1.5')).toBe(1.5);
    expect(parseQuantity('1.50')).toBe(1.5);
    // Nei prezzi resta decimale.
    expect(parseNumber('1.500')).toBe(1.5);
  });
  it('incompleto → NaN', () => {
    expect(parseQuantity('4x')).toBeNaN();
    expect(parseQuantity('x125')).toBeNaN();
    expect(parseQuantity('')).toBeNaN();
  });
});
