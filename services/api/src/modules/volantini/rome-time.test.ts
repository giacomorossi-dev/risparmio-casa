import { describe, expect, it } from 'vitest';

import { lastRomeMidnight } from './rome-time.ts';

const at = (iso: string) => lastRomeMidnight(new Date(iso)).toISOString();

describe('lastRomeMidnight', () => {
  it("d'inverno la mezzanotte di Roma è alle 23 UTC del giorno prima", () => {
    expect(at('2026-12-20T15:00:00Z')).toBe('2026-12-19T23:00:00.000Z');
  });
  it("d'estate alle 22 UTC", () => {
    expect(at('2026-07-01T10:00:00Z')).toBe('2026-06-30T22:00:00.000Z');
  });
  it('a mezzanotte esatta è quella mezzanotte', () => {
    expect(at('2026-12-20T23:00:00Z')).toBe('2026-12-20T23:00:00.000Z');
  });
  it("il giorno in cui si passa all'ora legale", () => {
    expect(at('2026-03-29T12:00:00Z')).toBe('2026-03-28T23:00:00.000Z');
  });
  it("il giorno in cui si torna all'ora solare", () => {
    expect(at('2026-10-25T12:00:00Z')).toBe('2026-10-24T22:00:00.000Z');
  });
});
