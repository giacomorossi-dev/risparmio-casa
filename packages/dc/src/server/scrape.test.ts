// Which flyers are near a place: the retailers asked for, and the categories that can't be read.
import { describe, expect, test } from 'vitest';
import { CATEGORIES, type Category } from '../model/categories.ts';
import type { Flyer } from '../model/types.ts';
import { findFlyers } from './scrape.ts';

const [iper, discount] = CATEGORIES as [Category, Category];
const flyer = (name: string, slug: string, category = iper): Flyer => ({
  name,
  slug,
  imageUrl: '',
  category,
  url: `https://www.doveconviene.it/x/${slug}?flyerId=1`,
});
const place = { name: 'Rimini', zip: null, lat: 44, lng: 12 };

const withoutSlug = ({ slug: _slug, ...rest }: Flyer): Flyer => rest;

describe('findFlyers', () => {
  test('findFlyers: solo le insegne scelte, per slug o nome esatto', async () => {
    const found = await findFlyers(
      place,
      [flyer('Lidl', 'lidl'), withoutSlug(flyer('Conad', ''))],
      async () => [flyer('Lidl', 'lidl'), flyer('Conad City', 'conad-city'), flyer('Conad', 'x')],
    );
    expect(found.flyers.map((f) => f.name)).toEqual(['Lidl', 'Conad']);
    expect(found.errors).toEqual([]);
  });

  test('findFlyers: una categoria non letta è un errore e non entra in readCategories', async () => {
    const found = await findFlyers(
      place,
      [flyer('Conad', 'conad'), flyer('Eurospin', 'eurospin', discount)],
      async (_place, category) => {
        if (category === discount) throw new Error('boom');
        return [flyer('Conad', 'conad')];
      },
    );
    expect(found.errors).toHaveLength(1);
    expect(found.errors[0]).toContain(`Categoria ${discount.name} non letta:`);
    expect(found.readCategories).toEqual(['iper-e-super']);
  });
});
