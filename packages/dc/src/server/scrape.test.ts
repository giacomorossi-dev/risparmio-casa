// The search stream: which flyers are read, and what happens when one fails.
import { describe, expect, test, vi } from 'vitest';
import { CATEGORIES, type Category } from '../model/categories.ts';
import type { Flyer, ScrapeMessage } from '../model/types.ts';
import { findFlyers, type ScrapeDeps, scrapeFlyersStream } from './scrape.ts';

const [iper, discount] = CATEGORIES as [Category, Category];
const flyer = (name: string, slug: string, category = iper): Flyer => ({
  name,
  slug,
  imageUrl: '',
  category,
  url: `https://www.doveconviene.it/x/${slug}?flyerId=1`,
});
const nearby: Record<string, Flyer[]> = {
  'iper-e-super': [
    flyer('Conad', 'conad'),
    flyer('Conad City', 'conad-city'),
    flyer('Coop', 'coop'),
  ],
  discount: [flyer('Eurospin', 'eurospin', discount)],
};
const place = { name: 'Rimini', zip: null, lat: 44, lng: 12 };

function deps(failing: string[] = []): ScrapeDeps & { read: string[] } {
  const read: string[] = [];
  return {
    read,
    nearbyFlyers: async (_place, category) => nearby[category.url.split('/').pop() ?? ''] ?? [],
    flyerPage: async (f) => {
      read.push(f.slug ?? '');
      if (failing.includes(f.slug ?? '')) throw new Error('GET … → 404');
      return {
        products: [
          { name: 'Latte intero', imageUrl: null, price: 1 },
          { name: 'Pasta', imageUrl: null, price: 2 },
        ],
        validUntil: '2099-01-01',
      };
    },
  };
}

const collect = async (gen: AsyncGenerator<ScrapeMessage>) => {
  const out: ScrapeMessage[] = [];
  for await (const m of gen) out.push(m);
  return out;
};
/** Everything after the { total } that opens every search. */
const afterTotal = (out: ScrapeMessage[]) => out.filter((m) => !('total' in m));

describe('scrapeFlyersStream', () => {
  test("only the chosen retailers, by slug: Conad doesn't pull in Conad City", async () => {
    const d = deps();
    const out = await collect(
      scrapeFlyersStream(
        place,
        [flyer('Conad', 'conad'), flyer('Eurospin', 'eurospin', discount)],
        [{ name: 'latte' }],
        d,
      ),
    );
    expect(d.read).toEqual(['conad', 'eurospin']);
    expect(afterTotal(out).every((m) => 'flyer' in m)).toBe(true);
  });

  test('retailers saved by name only still match by exact name', async () => {
    const d = deps();
    const legacy = { name: 'Coop', imageUrl: '', category: iper };
    await collect(scrapeFlyersStream(place, [legacy], [{ name: 'latte' }], d));
    expect(d.read).toEqual(['coop']);
  });

  test('the stream filters the whole page by the queries', async () => {
    const out = await collect(
      scrapeFlyersStream(place, [flyer('Coop', 'coop')], [{ name: 'latte' }], deps()),
    );
    expect(afterTotal(out)).toEqual([
      {
        flyer: expect.objectContaining({
          name: 'Coop',
          validUntil: '2099-01-01',
          products: [{ name: 'Latte intero', imageUrl: null, price: 1, query: 'latte' }],
        }),
      },
    ]);
  });

  test('a flyer that fails is reported and the others are still read', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const d = deps(['conad']);
    const out = await collect(
      scrapeFlyersStream(
        place,
        [flyer('Conad', 'conad'), flyer('Coop', 'coop')],
        [{ name: 'latte' }],
        d,
      ),
    );
    expect(d.read).toEqual(['conad', 'coop']);
    const [first, second] = afterTotal(out);
    expect(first).toMatchObject({ flyerError: { name: 'Conad' } });
    expect(second).toMatchObject({ flyer: { name: 'Coop' } });
  });

  test('says how many flyers it will read before reading them', async () => {
    const out = await collect(
      scrapeFlyersStream(
        place,
        [flyer('Conad', 'conad'), flyer('Coop', 'coop'), flyer('Eurospin', 'eurospin', discount)],
        [{ name: 'latte' }],
        deps(),
      ),
    );
    expect(out[0]).toEqual({ total: 3 });
    expect(out.slice(1).every((m) => 'flyer' in m)).toBe(true);
  });

  test('stops reading when the search is cancelled', async () => {
    const d = deps();
    const controller = new AbortController();
    const out: ScrapeMessage[] = [];
    for await (const m of scrapeFlyersStream(
      place,
      [flyer('Conad', 'conad'), flyer('Coop', 'coop'), flyer('Conad City', 'conad-city')],
      [{ name: 'latte' }],
      d,
      controller.signal,
    )) {
      out.push(m);
      if ('flyer' in m) controller.abort();
    }
    expect(afterTotal(out)).toHaveLength(1);
    expect(d.read).toHaveLength(1);
  });
});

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
