import { describe, expect, it } from 'vitest';

import { whenText } from './when.ts';

const now = new Date(2026, 11, 28, 18, 0).getTime();

describe('quando, a parole', () => {
  it.each([
    [new Date(2026, 11, 28, 15, 42), 'oggi 15:42'],
    [new Date(2026, 11, 28, 0, 5), 'oggi 0:05'],
    [new Date(2026, 11, 27, 9, 10), 'ieri 9:10'],
    [new Date(2026, 11, 3, 12, 0), '3 dic'],
    [new Date(2025, 11, 3, 12, 0), '3 dic 2025'],
  ])('%s', (date, text) => {
    expect(whenText(date.getTime(), now)).toBe(text);
  });
  it('ieri anche a cavallo del mese', () => {
    const firstOfMonth = new Date(2026, 11, 1, 8, 0).getTime();
    expect(whenText(new Date(2026, 10, 30, 22, 30).getTime(), firstOfMonth)).toBe('ieri 22:30');
  });
});
