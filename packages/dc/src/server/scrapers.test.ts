// Parser tests against real doveconviene.it pages saved in __fixtures__.
// Assertions are structural so they keep passing after `fixtures:update`;
// if they fail after a refresh, the site markup changed.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { BASE_URL, CATEGORIES, type Category } from '../model/categories.ts';
import {
  filterProducts,
  flyerIdOf,
  type NormalizedQuery,
  normalizeQueries,
  parseFlyerCards,
  parseFlyerMeta,
  parseFlyerPage,
} from './flyers.ts';

const parseFlyerData = (html: string, queries: NormalizedQuery[]) =>
  filterProducts(parseFlyerPage(html), queries);

const fixture = (name: string) =>
  readFileSync(new URL(`./__fixtures__/${name}`, import.meta.url), 'utf8');

const category = CATEGORIES[0] as Category;

describe('parseFlyerCards', () => {
  const cards = parseFlyerCards(fixture('nearby-category.html'), category);
  const withUrl = cards.filter((c) => c.url);

  test('finds flyer cards linking to the nearby flyers', () => {
    expect(withUrl.length).toBeGreaterThan(0);
    for (const c of withUrl) {
      expect(c.name).not.toBe('');
      expect(c.url).toMatch(new RegExp(`^${BASE_URL}/`));
      expect(c.url).toMatch(/[?&]flyerId=\d+/);
      expect(c.url).toContain(`/${c.slug}/`);
      expect(c.category).toBe(category);
    }
  });

  test("reads each flyer's own name, validity and, when near a store, distance", () => {
    for (const c of withUrl) {
      expect(c.title).toBeTruthy();
      expect(c.validity).toBeTruthy();
      // Flyers with no store nearby (e.g. online shops) have no distance.
      if (c.distance) expect(c.distance).toMatch(/^\d+([.,]\d+)? ?(m|km)$/);
    }
    expect(withUrl.filter((c) => c.distance).length).toBeGreaterThan(withUrl.length / 2);
  });
});

describe('parseFlyerData (fixture)', () => {
  const html = fixture('flyer.html');
  // An empty query matches every product: handy to inspect the whole flyer.
  const all = parseFlyerData(html, [{ name: '', label: 'tutto' }]);

  test('extracts products with prices from JSON-LD', () => {
    expect(all.products.length).toBeGreaterThan(0);
    for (const p of all.products) {
      expect(p.name).not.toBe('');
      if (p.price !== null) expect(Number.isFinite(p.price)).toBe(true);
    }
  });

  test('extracts the expiry date', () => {
    expect(all.validUntil).not.toBeNull();
    expect(Number.isNaN(Date.parse(all.validUntil ?? ''))).toBe(false);
  });

  test('filters by product query and max price', () => {
    const found = all.products.find((p) => p.price !== null);
    if (!found || found.price === null) throw new Error('no priced product');
    const price = found.price;
    const query = normalizeQueries([{ name: found.name }])[0] as NormalizedQuery;
    // Found again by its own name, it says so.
    const target = { ...found, query: found.name };

    expect(parseFlyerData(html, [query]).products).toContainEqual(target);
    expect(parseFlyerData(html, [{ ...query, maxPrice: price }]).products).toContainEqual(target);
    expect(
      parseFlyerData(html, [{ ...query, maxPrice: price - 0.01 }]).products,
    ).not.toContainEqual(target);
    expect(
      parseFlyerData(html, normalizeQueries([{ name: 'prodotto-inesistente-xyz' }])).products,
    ).toEqual([]);
  });
});

describe('parseFlyerData (JSON-LD edge cases)', () => {
  const page = (...blocks: string[]) =>
    `<html><head>${blocks
      .map((b) => `<script type="application/ld+json">${b}</script>`)
      .join('')}</head></html>`;

  test('reads arrays, string prices and the Article expiry; skips bad blocks', () => {
    const html = page(
      '{ not json',
      JSON.stringify({ '@type': 'Article', expires: '2099-01-31' }),
      JSON.stringify([
        {
          '@type': 'Product',
          name: 'Latte Intero 1L',
          image: ['https://img/1.png', 'https://img/2.png'],
          offers: { price: '1.19' },
        },
        { '@type': 'Product', name: 'Burro 250g', offers: { price: 2.49 } },
        { '@type': 'Product', offers: { price: 9 } },
        { '@type': 'Offer', name: 'Latte scremato' },
      ]),
    );

    expect(parseFlyerData(html, normalizeQueries([{ name: 'latte' }]))).toEqual({
      validUntil: '2099-01-31',
      products: [
        {
          name: 'Latte Intero 1L',
          imageUrl: 'https://img/1.png',
          price: 1.19,
          query: 'latte',
        },
      ],
    });
  });

  test('a max price excludes products without a price', () => {
    const html = page(JSON.stringify({ '@type': 'Product', name: 'Pane', offers: {} }));
    expect(parseFlyerData(html, [{ name: 'pane', label: 'pane' }]).products).toHaveLength(1);
    expect(parseFlyerData(html, [{ name: 'pane', label: 'pane', maxPrice: 5 }]).products).toEqual(
      [],
    );
  });
});

describe('parseFlyerData (matching and prices)', () => {
  const page = (...products: { name: string; price?: unknown }[]) =>
    `<html><head><script type="application/ld+json">${JSON.stringify(
      products.map((p) => ({
        '@type': 'Product',
        name: p.name,
        offers: { price: p.price ?? 1 },
      })),
    )}</script></head></html>`;
  const names = (html: string, query: string) =>
    parseFlyerData(html, normalizeQueries([{ name: query }])).products.map((p) => p.name);

  test('every word of the query, in any order, ignoring case and accents', () => {
    const html = page(
      { name: 'Pizza Buitoni Margherita 2x330 g' },
      { name: 'Margherita surgelata' },
      { name: 'Caffè Borbone' },
    );
    expect(names(html, 'pizza margherita')).toEqual(['Pizza Buitoni Margherita 2x330 g']);
    expect(names(html, 'CAFFE')).toEqual(['Caffè Borbone']);
  });

  test('each product says which searched product found it (the first that matches)', () => {
    const html = page(
      { name: 'Latte intero' },
      { name: 'Nutella 750 g' },
      { name: 'Latte e Nutella' },
    );
    const found = parseFlyerData(
      html,
      normalizeQueries([{ name: ' Nutella ' }, { name: 'latte' }]),
    ).products;
    expect(found.map((p) => [p.name, p.query])).toEqual([
      ['Latte intero', 'latte'],
      ['Nutella 750 g', 'Nutella'],
      ['Latte e Nutella', 'Nutella'],
    ]);
  });

  test('prices with a decimal comma; unreadable prices become null', () => {
    const html = page({ name: 'Latte A', price: '1,19' }, { name: 'Latte B', price: 'boh' });
    expect(
      parseFlyerData(html, normalizeQueries([{ name: 'latte' }])).products.map((p) => p.price),
    ).toEqual([1.19, null]);
  });
});

describe('normalizeQueries', () => {
  test('normalizes names, keeps max price, drops empty queries', () => {
    expect(
      normalizeQueries([
        { name: '  Burro DI montagna ', maxPrice: 4 },
        { name: '   ' },
        { name: 'Latte' },
      ]),
    ).toEqual([
      { name: 'burro di montagna', label: 'Burro DI montagna', maxPrice: 4 },
      { name: 'latte', label: 'Latte', maxPrice: undefined },
    ]);
  });
});

describe('flyer identity and meta', () => {
  const card = (href: string) =>
    `<div class="flyersGrid__item"><a class="flyerCard__body" href="${href}"></a></div>`;

  test("l'indirizzo di una scheda perde sp e tiene flyerId e flyerPage", () => {
    const [flyer] = parseFlyerCards(
      card('/iper-e-super/lidl/volantino/x?flyerId=1771000&flyerPage=1&sp=5'),
      category,
    );
    expect(flyer?.url).toBe(
      'https://www.doveconviene.it/iper-e-super/lidl/volantino/x?flyerId=1771000&flyerPage=1',
    );
  });

  test('flyerIdOf legge flyerId; senza, null', () => {
    expect(
      flyerIdOf(
        'https://www.doveconviene.it/iper-e-super/lidl/volantino/x?flyerId=1771000&flyerPage=1',
      ),
    ).toBe('1771000');
    expect(flyerIdOf('https://www.doveconviene.it/iper-e-super/lidl/volantino/x')).toBeNull();
  });

  test('parseFlyerMeta legge codice della pubblicazione e scadenza', () => {
    expect(parseFlyerMeta(fixture('flyer.html'))).toEqual({
      publicationId: 'it_it_938259',
      expiresOn: '2026-10-18',
    });
  });

  test('parseFlyerMeta: scadenza con ora → solo il giorno; pagina vuota → null e null', () => {
    const html = `<script type="application/ld+json">{"@type": "Article", "expires": "2026-12-16T23:59:59+01:00"}</script>`;
    expect(parseFlyerMeta(html).expiresOn).toBe('2026-12-16');
    expect(parseFlyerMeta('<html></html>')).toEqual({ publicationId: null, expiresOn: null });
  });
});
