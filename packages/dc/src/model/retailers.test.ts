import { describe, expect, test } from 'vitest';

import { CATEGORIES } from './categories.ts';
import { toSelection } from './retailers.ts';
import type { Retailer } from './types.ts';

describe('toSelection', () => {
  test("tiene nome, slug, immagine e categoria: la forma che la ricerca su dc vuole per un'insegna", () => {
    const category = CATEGORIES[0] as (typeof CATEGORIES)[number];
    const conad: Retailer = {
      name: 'Conad City',
      slug: 'conad-city',
      imageUrl: 'https://img.test/conad.png',
      category,
      kind: 'store',
    };
    expect(toSelection(conad)).toEqual({
      name: 'Conad City',
      slug: 'conad-city',
      imageUrl: 'https://img.test/conad.png',
      category,
    });
  });
});
