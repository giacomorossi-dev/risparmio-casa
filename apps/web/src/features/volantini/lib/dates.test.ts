import { expect, test } from 'vitest';
import { dayMonth } from './dates.ts';

test('dayMonth', () => {
  expect(dayMonth('2026-12-24')).toBe('24/12');
  expect(dayMonth(null)).toBeNull();
});
