import { describe, expect, it } from 'vitest';
import { evaluate } from './expression.ts';

describe('evaluate (calcolatrice)', () => {
  it('le quattro operazioni con precedenza', () => {
    expect(evaluate('2+3*4')).toBe(14);
    expect(evaluate('(2+3)*4')).toBe(20);
    expect(evaluate('10/4')).toBe(2.5);
    expect(evaluate('10 - 2 - 3')).toBe(5);
    expect(evaluate('12 / 2 / 3')).toBe(2);
  });
  it('virgola decimale e simboli italiani', () => {
    expect(evaluate('2x1,29 + 3,50')).toBeCloseTo(6.08);
    expect(evaluate('3 × 2')).toBe(6);
    expect(evaluate('9 ÷ 3')).toBe(3);
    expect(evaluate('9 : 3')).toBe(3);
    expect(evaluate('2 X 2')).toBe(4);
    expect(evaluate('7 − 2')).toBe(5);
  });
  it('segno davanti', () => {
    expect(evaluate('-3 + 5')).toBe(2);
    expect(evaluate('2 * -3')).toBe(-6);
    expect(evaluate('-(2+3)')).toBe(-5);
  });
  it('percentuali da cassa', () => {
    expect(evaluate('50 - 20%')).toBe(40);
    expect(evaluate('50 + 10%')).toBeCloseTo(55);
    expect(evaluate('50 * 20%')).toBe(10);
    expect(evaluate('20%')).toBe(0.2);
    expect(evaluate('(40 + 10) - 20%')).toBe(40);
  });
  it('mai «-0»', () => {
    expect(Object.is(evaluate('0 * -1'), 0)).toBe(true);
    expect(Object.is(evaluate('-0'), 0)).toBe(true);
  });
  it('conto incompleto o sbagliato → null', () => {
    expect(evaluate('')).toBeNull();
    expect(evaluate('2+')).toBeNull();
    expect(evaluate('(2+3')).toBeNull();
    expect(evaluate('2+3)')).toBeNull();
    expect(evaluate('2 ++ 3')).toBeNull();
    expect(evaluate('abc')).toBeNull();
    expect(evaluate('1,2,3')).toBeNull();
    expect(evaluate('5/0')).toBeNull();
  });
});
