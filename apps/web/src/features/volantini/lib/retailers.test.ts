import { CATEGORIES, type Category, type Retailer } from '@rc/dc/model';
import { describe, expect, test } from 'vitest';
import {
  findRetailers,
  knownRetailers,
  POPULAR_RETAILERS,
  popularRetailers,
  retailerInitials,
} from './retailers.ts';

const retailer = (name: string, slug: string): Retailer => ({
  name,
  slug,
  imageUrl: '',
  category: CATEGORIES[0] as Category,
});

describe('retailerInitials', () => {
  test('first letters of the first two words, uppercase', () => {
    expect(retailerInitials('Conad City')).toBe('CC');
    expect(retailerInitials('coop')).toBe('C');
    expect(retailerInitials('  Il   Gigante  Market ')).toBe('IG');
  });
});

describe('knownRetailers', () => {
  test('the slugs in the list, in order; unknown ones are skipped', () => {
    const conad = retailer('Conad', 'conad');
    const coop = retailer('Coop', 'coop');
    const bySlug = new Map([
      ['conad', conad],
      ['coop', coop],
    ]);
    expect(knownRetailers(['coop', 'gone', 'conad'], bySlug)).toEqual([coop, conad]);
  });
});

describe('findRetailers', () => {
  const names = [
    'Pet Store Conad',
    'Conad',
    'Conad City',
    'Margherita Conad',
    'Spazio Conad',
    'Coop',
    'Ipercoop',
  ];
  const all = names.map((n) => retailer(n, n.toLowerCase().replaceAll(' ', '-')));
  const found = (q: string) => findRetailers(all, q).map((r) => r.name);

  test('the exact name first, then the names that start with it, then the others', () => {
    expect(found('conad')).toEqual([
      'Conad',
      'Conad City',
      'Pet Store Conad',
      'Margherita Conad',
      'Spazio Conad',
    ]);
  });

  test('a word that starts with it comes before a name that only contains it', () => {
    expect(found('coop')).toEqual(['Coop', 'Ipercoop']);
  });

  test('without accents or capitals, and with spaces around', () => {
    expect(found('  CONAD city ')).toEqual(['Conad City']);
  });
});

describe('popularRetailers', () => {
  test('the well-known chains in the list order; those missing are skipped', () => {
    const lidl = retailer('Lidl', 'lidl');
    const conad = retailer('Conad', 'conad');
    const other = retailer('A&O', 'a-o');
    expect(popularRetailers([other, lidl, conad])).toEqual([conad, lidl]);
  });

  test('the list starts with the biggest chains', () => {
    expect(POPULAR_RETAILERS.slice(0, 3)).toEqual(['conad', 'coop', 'esselunga']);
  });
});
