import { expect, test } from 'vitest';
import { euro, unitPrice } from './price.ts';

test('unitPrice: price per kilo or litre when the name says the size', () => {
  expect(unitPrice('Gelato 500 g', 2.69)).toEqual({ value: 5.38, per: 'kg' });
  expect(unitPrice('Cura Lavastoviglie 250 ml', 1.19)).toEqual({ value: 4.76, per: 'l' });
  expect(unitPrice('Pizza 24x38', 1.99)).toBeNull();
  expect(unitPrice('Gelato 500 g', null)).toBeNull();
});

test('euro', () => {
  expect(euro(1.5)).toBe('1,50 €');
});
