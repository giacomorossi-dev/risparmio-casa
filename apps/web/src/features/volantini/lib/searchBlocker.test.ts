import { CATEGORIES, type Category, type Preset, type Retailer } from '@rc/dc/model';
import { describe, expect, it } from 'vitest';

import { searchable, searchBlocker } from './searchBlocker.ts';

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
  it('senza preset chiede di crearne uno', () => {
    expect(searchBlocker([], catalog(), null)).toBe('Crea un preset');
  });

  it("dice perché l'elenco delle insegne manca", () => {
    expect(searchBlocker([preset()], catalog({ error: 'giù' }), null)).toBe(
      'Elenco delle insegne non disponibile',
    );
    expect(searchBlocker([preset()], catalog({ ...empty, status: building }), null)).toBe(
      'Elenco delle insegne in preparazione',
    );
    expect(searchBlocker([preset()], catalog(empty), null)).toBe(
      'Elenco delle insegne non ancora caricato',
    );
  });

  it('nessun preset con negozi in elenco, o con negozi e prodotti, non si cerca', () => {
    // «Negozi», come nella pagina.
    expect(searchBlocker([preset({ retailers: ['sparita'] })], catalog(), null)).toBe(
      'I preset non hanno negozi',
    );
    expect(
      searchBlocker(
        [preset({ products: [] }), preset({ id: 'p2', retailers: [] })],
        catalog(),
        null,
      ),
    ).toBe('I preset non hanno prodotti');
  });

  it('un preset senza negozi accanto a uno cercabile non blocca', () => {
    expect(searchBlocker([preset({ id: 'p0', retailers: [] }), preset()], catalog(), 2)).toBeNull();
  });

  it('null quando la ricerca può partire', () => {
    expect(searchBlocker([preset()], catalog(), 3)).toBeNull();
  });

  it('senza volantini scaricati lo dice; con il numero ancora ignoto non blocca', () => {
    expect(searchBlocker([preset()], catalog(), 0)).toBe(
      'Nessun volantino ancora letto per questi negozi',
    );
    expect(searchBlocker([preset()], catalog(), null)).toBeNull();
  });

  it('gli altri motivi vengono prima dei volantini', () => {
    expect(searchBlocker([preset({ products: [] })], catalog(), 0)).toBe(
      'I preset non hanno prodotti',
    );
  });
});

describe('searchable', () => {
  it('i preset con negozi in elenco e prodotti', () => {
    const ok = preset();
    const bySlug = catalog().bySlug;
    expect(
      searchable(
        [preset({ id: 'a', retailers: [] }), ok, preset({ id: 'b', products: [] })],
        bySlug,
      ),
    ).toEqual([ok]);
  });
});
