import { describe, expect, test } from 'vitest';
import {
  DEFAULT_LEVEL,
  DOWNLOAD_LEVELS,
  flyerPageUrl,
  isPastExpiry,
  placeKey,
  romeDay,
} from './downloads.ts';

describe('downloads', () => {
  test('placeKey: 3 decimali', () => {
    expect(placeKey({ lat: 44.06349, lng: 12.5651 })).toBe('44.063,12.565');
  });

  test('flyerPageUrl cambia o aggiunge flyerPage', () => {
    expect(flyerPageUrl('https://x.it/v?flyerId=1&flyerPage=1', 12)).toBe(
      'https://x.it/v?flyerId=1&flyerPage=12',
    );
    expect(flyerPageUrl('https://x.it/v?flyerId=1', 3)).toBe(
      'https://x.it/v?flyerId=1&flyerPage=3',
    );
  });

  test("romeDay usa l'ora italiana", () => {
    expect(romeDay(new Date('2026-12-15T23:30:00Z'))).toBe('2026-12-16');
  });

  test('isPastExpiry: il giorno di scadenza vale ancora', () => {
    expect(isPastExpiry('2026-12-16', new Date('2026-12-16T22:59:00Z'))).toBe(false);
    expect(isPastExpiry('2026-12-16', new Date('2026-12-16T23:00:00Z'))).toBe(true);
    expect(isPastExpiry(null, new Date('2026-12-16T23:00:00Z'))).toBe(false);
  });

  test('DOWNLOAD_LEVELS come nella spec; predefinito medio', () => {
    expect(DOWNLOAD_LEVELS).toEqual({
      low: { label: 'Basso', rest: 1, minFreeGb: 12, unloadWhenIdle: true },
      medium: { label: 'Medio', rest: 0.5, minFreeGb: 8, unloadWhenIdle: false },
      high: { label: 'Alto', rest: 0, minFreeGb: 8, unloadWhenIdle: false },
    });
    expect(DEFAULT_LEVEL).toBe('medium');
  });
});
