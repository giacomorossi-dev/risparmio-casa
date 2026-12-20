// Parser tests against real doveconviene.it pages saved in __fixtures__, and the product filter.
// Assertions are structural so they keep passing after `fixtures:update`;
// if they fail after a refresh, the site markup changed.
import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { BASE_URL, CATEGORIES, type Category } from '../model/categories.ts';
import {
  filterProducts,
  flyerIdOf,
  normalizeQueries,
  parseFlyerCards,
  parseFlyerMeta,
} from './flyers.ts';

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

describe('filterProducts', () => {
  const page = (...products: { name: string; price?: number | null }[]) => ({
    validUntil: '2099-01-31',
    products: products.map((p) => ({
      name: p.name,
      imageUrl: null,
      price: p.price === undefined ? 1 : p.price,
    })),
  });
  const names = (p: ReturnType<typeof page>, query: string) =>
    filterProducts(p, normalizeQueries([{ name: query }])).products.map((x) => x.name);

  test('every word of the query, in any order, ignoring case and accents', () => {
    const p = page(
      { name: 'Pizza Buitoni Margherita 2x330 g' },
      { name: 'Margherita surgelata' },
      { name: 'Caffè Borbone' },
    );
    expect(names(p, 'pizza margherita')).toEqual(['Pizza Buitoni Margherita 2x330 g']);
    expect(names(p, 'CAFFE')).toEqual(['Caffè Borbone']);
  });

  test('each product says which searched product found it (the first that matches)', () => {
    const p = page(
      { name: 'Latte intero' },
      { name: 'Nutella 750 g' },
      { name: 'Latte e Nutella' },
    );
    const found = filterProducts(p, normalizeQueries([{ name: ' Nutella ' }, { name: 'latte' }]));
    expect(found.products.map((x) => [x.name, x.query])).toEqual([
      ['Latte intero', 'latte'],
      ['Nutella 750 g', 'Nutella'],
      ['Latte e Nutella', 'Nutella'],
    ]);
  });

  test('keeps the page and the expiry date of what it finds', () => {
    const p = {
      validUntil: '2099-01-31',
      products: [{ name: 'Latte', imageUrl: null, price: 1, page: 4 }],
    };
    expect(filterProducts(p, normalizeQueries([{ name: 'latte' }]))).toEqual({
      validUntil: '2099-01-31',
      products: [{ name: 'Latte', imageUrl: null, price: 1, page: 4, query: 'latte' }],
    });
  });

  test('a max price excludes products without a price or above it', () => {
    const p = page(
      { name: 'Pane', price: null },
      { name: 'Pane integrale', price: 6 },
      { name: 'Pane bianco', price: 2 },
    );
    const query = [{ name: 'pane', label: 'pane', maxPrice: 5 }];
    expect(filterProducts(p, query).products.map((x) => x.name)).toEqual(['Pane bianco']);
    expect(filterProducts(p, [{ name: 'pane', label: 'pane' }]).products).toHaveLength(3);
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
