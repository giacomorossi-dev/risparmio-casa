import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

import {
  readRecentStores,
  rememberStore,
  type StoreOption,
  sameStore,
  storeKey,
  storeOptions,
} from './stores.ts';

const retailer = (retailerSlug: string, name: string): StoreOption => ({
  name,
  retailerSlug,
  imageUrl: `/logo/${retailerSlug}.png`,
});

const RETAILERS: StoreOption[] = [
  retailer('pet-store-conad', 'Pet Store Conad'),
  retailer('conad', 'Conad'),
  retailer('coop', 'Coop'),
  retailer('lidl', 'Lidl'),
  retailer('a-o', 'A&O'),
];

describe('lo stesso negozio', () => {
  test('la stessa insegna, anche col nome scritto diverso', () => {
    expect(
      sameStore({ name: 'Conad', retailerSlug: 'conad' }, { name: 'CONAD', retailerSlug: 'conad' }),
    ).toBe(true);
    expect(
      sameStore({ name: 'Conad', retailerSlug: 'conad' }, { name: 'Conad', retailerSlug: 'coop' }),
    ).toBe(false);
  });

  test('senza insegna, lo stesso nome senza maiuscole né accenti', () => {
    expect(sameStore({ name: 'Mercato Città' }, { name: ' mercato citta ' })).toBe(true);
    expect(sameStore({ name: 'Conad' }, { name: 'Conad', retailerSlug: 'conad' })).toBe(false);
    expect(storeKey({ name: 'Amazon' })).toBe('nome:amazon');
  });
});

describe('le voci del menu dei negozi', () => {
  test('senza ricerca: gli ultimi usati col logo, poi le catene diffuse senza doppioni', () => {
    const options = storeOptions(
      RETAILERS,
      [{ name: 'Amazon' }, { name: 'Coop', retailerSlug: 'coop' }],
      '  ',
    );
    expect(options.map((o) => o.name)).toEqual(['Amazon', 'Coop', 'Conad', 'Lidl']);
    expect(options[1]?.imageUrl).toBe('/logo/coop.png');
    expect(options.some((o) => o.create)).toBe(false);
  });

  test('«conad»: prima Conad, poi Pet Store Conad; si chiama così, quindi niente «Usa»', () => {
    const options = storeOptions(RETAILERS, [], 'conad');
    expect(options.map((o) => o.name)).toEqual(['Conad', 'Pet Store Conad']);
  });

  test('«Amazon»: nessuna insegna, in fondo «Usa «Amazon»»', () => {
    expect(storeOptions(RETAILERS, [], ' Amazon ')).toEqual([{ name: 'Amazon', create: true }]);
  });

  test('un negozio scritto a mano già usato si trova, e non si propone di nuovo', () => {
    const options = storeOptions(RETAILERS, [{ name: 'Mercato rionale' }], 'mercato');
    expect(options).toEqual([{ name: 'Mercato rionale' }, { name: 'mercato', create: true }]);
    expect(storeOptions(RETAILERS, [{ name: 'Mercato rionale' }], 'mercato rionale')).toEqual([
      { name: 'Mercato rionale' },
    ]);
  });

  test('al più 50 insegne, più «Usa»', () => {
    const many = Array.from({ length: 80 }, (_, i) => retailer(`super-${i}`, `Super ${i}`));
    const options = storeOptions(many, [], 'super');
    expect(options).toHaveLength(51);
    expect(options.at(-1)).toEqual({ name: 'super', create: true });
  });
});

describe('gli ultimi negozi usati', () => {
  let saved: Record<string, string>;
  beforeEach(() => {
    saved = {};
    vi.stubGlobal('window', {
      localStorage: {
        getItem: (k: string) => saved[k] ?? null,
        setItem: (k: string, v: string) => {
          saved[k] = v;
        },
      },
    });
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  test('all’inizio nessuno; un valore rovinato si scarta', () => {
    expect(readRecentStores()).toEqual([]);
    saved['rc:dispensa:negozi'] = '{non è json';
    expect(readRecentStores()).toEqual([]);
    saved['rc:dispensa:negozi'] = JSON.stringify([
      { name: 'Conad', retailerSlug: 'conad', imageUrl: 'x' },
      { name: '' },
      { nome: 'Coop' },
      'Lidl',
      { name: 'Amazon', retailerSlug: 3 },
    ]);
    expect(readRecentStores()).toEqual([{ name: 'Conad', retailerSlug: 'conad' }]);
  });

  test('quello appena usato va in cima, senza doppioni, al più 5', () => {
    for (const name of ['A', 'B', 'C', 'D', 'E', 'F']) rememberStore({ name });
    expect(readRecentStores().map((s) => s.name)).toEqual(['F', 'E', 'D', 'C', 'B']);
    rememberStore({ name: 'c' });
    expect(readRecentStores().map((s) => s.name)).toEqual(['c', 'F', 'E', 'D', 'B']);
  });

  test('si salvano solo nome e insegna', () => {
    rememberStore({ name: 'Conad', retailerSlug: 'conad', imageUrl: 'x', create: false } as never);
    expect(JSON.parse(saved['rc:dispensa:negozi'] ?? '')).toEqual([
      { name: 'Conad', retailerSlug: 'conad' },
    ]);
  });
});
