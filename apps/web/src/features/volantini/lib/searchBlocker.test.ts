import { CATEGORIES, type Category, type Preset, type Retailer } from '@rc/dc/model';
import { describe, expect, it } from 'vitest';

import { searchBlocker } from './searchBlocker.ts';

const conad: Retailer = {
  name: 'Conad',
  slug: 'conad',
  imageUrl: '',
  category: CATEGORIES[0] as Category,
};
const preset = (over: Partial<Preset> = {}): Preset => ({
  id: 'p1',
  name: 'Spesa',
  retailers: ['conad'],
  products: [{ name: 'latte' }],
  createdAt: 1,
  updatedAt: 1,
  ...over,
});
const catalog = (over: Partial<Parameters<typeof searchBlocker>[1]> = {}) => ({
  status: null,
  retailers: [conad],
  bySlug: new Map([['conad', conad]]),
  error: null,
  ...over,
});
const building = { updatedAt: null, count: 0, building: true, progress: null, error: null };
const empty = { retailers: [], bySlug: new Map() };

describe('searchBlocker', () => {
  it('senza preset attivo chiede di sceglierne uno', () => {
    expect(searchBlocker(null, catalog())).toBe('Scegli un preset');
  });

  it("dice perché l'elenco delle insegne manca", () => {
    expect(searchBlocker(preset(), catalog({ error: 'giù' }))).toBe(
      'Elenco delle insegne non disponibile',
    );
    expect(searchBlocker(preset(), catalog({ ...empty, status: building }))).toBe(
      'Elenco delle insegne in preparazione',
    );
    expect(searchBlocker(preset(), catalog(empty))).toBe(
      'Elenco delle insegne non ancora caricato',
    );
  });

  it('un preset senza insegne in elenco o senza prodotti non si cerca', () => {
    expect(searchBlocker(preset({ retailers: ['sparita'] }), catalog())).toBe(
      'Il preset non ha insegne',
    );
    expect(searchBlocker(preset({ products: [] }), catalog())).toBe('Il preset non ha prodotti');
  });

  it('null quando la ricerca può partire', () => {
    expect(searchBlocker(preset(), catalog())).toBeNull();
  });
});
