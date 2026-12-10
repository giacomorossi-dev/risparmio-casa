// When a new retailer list replaces the current one, and when a saved
// partial build or the list itself is too old.
import { describe, expect, test } from 'vitest';
import type { CatalogEntry } from './catalog.ts';
import { acceptList, isResumable, isStale, RejectedList } from './catalog-rules.ts';

const DAY = 24 * 60 * 60 * 1000;

const entries = (n: number): CatalogEntry[] =>
  Array.from({ length: n }, (_, i) => ({
    name: `R${i}`,
    slug: `r${i}`,
    imageUrl: '',
    categorySlug: 'iper-e-super',
    kind: 'store',
  }));

describe('acceptList', () => {
  test('a much smaller new list does not replace the current one', () => {
    expect(() => acceptList(entries(79), 100)).toThrow(RejectedList);
    expect(() => acceptList(entries(79), 100)).toThrow('tengo');
  });

  test('retailers in categories the app does not know count as missing', () => {
    const renamed = entries(100).map((e, i) =>
      i < 30 ? { ...e, categorySlug: 'categoria-rinominata' } : e,
    );
    expect(() => acceptList(renamed, 100)).toThrow(RejectedList);
  });

  test('a similar new list replaces it', () => {
    const list = entries(85);
    expect(acceptList(list, 100)).toEqual(list);
  });

  test('a first build that finds nothing is an error, not an empty list', () => {
    expect(() => acceptList([], 0)).toThrow(RejectedList);
    expect(() => acceptList([], 0)).toThrow('nessuna insegna');
  });
});

describe('isResumable', () => {
  const partial = (startedAt: number) => ({
    startedAt: new Date(startedAt).toISOString(),
    pages: {},
    read: [],
    found: {},
    kinds: {},
    unreachable: 0,
  });
  const now = Date.parse('2026-12-09T12:00:00Z');

  test('a recent partial build is resumed, an old one starts over', () => {
    expect(isResumable(partial(now - DAY), now)).toBe(true);
    expect(isResumable(partial(now - 3 * DAY), now)).toBe(false);
  });
});

describe('isStale', () => {
  const now = Date.parse('2026-12-09T12:00:00Z');

  test('a list never built, or older than 7 days, is stale', () => {
    expect(isStale(null, now)).toBe(true);
    expect(isStale(new Date(now - 6 * DAY).toISOString(), now)).toBe(false);
    expect(isStale(new Date(now - 8 * DAY).toISOString(), now)).toBe(true);
  });
});
