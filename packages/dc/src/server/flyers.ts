import * as cheerio from 'cheerio';
import type { Category } from '../model/categories.ts';
import { BASE_URL } from '../model/categories.ts';
import type { Flyer, Product, ProductQuery } from '../model/types.ts';
import { absoluteUrl, collapseSpaces, fetchHtml, normalize } from './http.ts';

export interface NormalizedQuery {
  /** Folded: lowercase, single spaces, no accents. */
  name: string;
  /** As typed in the preset (trimmed): what the results are grouped by. */
  label: string;
  maxPrice?: number | undefined;
}

/** How names are compared: lowercase, single spaces, no accents. */
const fold = (s: string): string =>
  normalize(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

export const normalizeQueries = (products: ProductQuery[]): NormalizedQuery[] =>
  products
    .map((p) => ({
      name: fold(p.name),
      label: p.name.trim(),
      maxPrice: p.maxPrice,
    }))
    .filter((q) => q.name);

/** Every word of the query, in any order: "pizza margherita" finds "Pizza Buitoni Margherita". */
const matches = (name: string, query: NormalizedQuery): boolean => {
  const folded = fold(name);
  return query.name.split(' ').every((word) => folded.includes(word));
};

/** "1.19", "1,19" or 1.19; anything else is no price. */
const toPrice = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : typeof v === 'string' ? Number(v.replace(',', '.')) : NaN;
  return Number.isFinite(n) ? n : null;
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

const toItems = (data: unknown): unknown[] => (Array.isArray(data) ? data : [data]);

const isJsonLdProduct = (v: unknown): v is Record<string, unknown> =>
  isRecord(v) && v['@type'] === 'Product';

const getStringArray = (v: unknown): string[] => {
  if (typeof v === 'string') return [v];
  if (Array.isArray(v) && v.every((x) => typeof x === 'string')) return v as string[];
  return [];
};

/** dc's tracking parameter `sp` is dropped; flyerId and flyerPage stay. */
const cleanHref = (href: string): string => {
  if (!href) return href;
  const u = new URL(href, BASE_URL);
  u.searchParams.delete('sp');
  return href.startsWith('http') ? u.toString() : `${u.pathname}${u.search}`;
};

/** Parses the flyer cards of a category page. */
export function parseFlyerCards(html: string, category: Category): Flyer[] {
  const $ = cheerio.load(html);

  return $('.flyersGrid__item')
    .toArray()
    .map((el) => {
      const $el = $(el);
      const name = collapseSpaces($el.find('.flyerCard__titleText').text());
      const href = cleanHref($el.find('a.flyerCard__body').attr('href') ?? '');
      const dataBg = $el.find('.flyerCard__blurredBackground').attr('data-bg');
      // /iper-e-super/conad-city/volantino/ultime-offerte-conad-city?flyerId=…
      const slug = href.match(
        /^(?:https?:\/\/[^/]+)?\/[^/]+\/([^/]+)\/(?:volantino|offerte|catalogo)\//,
      )?.[1];
      // The cover's alt is the flyer's own name ("BIS", "Sottocosto").
      const title = collapseSpaces($el.find('.flyerCard__image').attr('alt') ?? '');
      const validity = collapseSpaces($el.find('.flyerCard__detailsPrimary').text());
      const distance = collapseSpaces($el.find('.flyerCard__detailsSecondary').text());
      return {
        name,
        ...(slug !== undefined && { slug }),
        url: href ? absoluteUrl(href) : '',
        imageUrl: dataBg ? absoluteUrl(dataBg) : '',
        category,
        ...(title && { title }),
        ...(validity && { validity }),
        ...(distance && { distance }),
      };
    });
}

/** The flyer's id on dc, from its `flyerId` parameter. */
export function flyerIdOf(url: string): string | null {
  try {
    return new URL(url).searchParams.get('flyerId');
  } catch {
    return null;
  }
}

/** What a flyer page tells besides its products: the viewer's code and the expiry day. */
export interface FlyerMeta {
  publicationId: string | null;
  /** "YYYY-MM-DD". */
  expiresOn: string | null;
}

/** The publication code and the expiry day of a flyer page. */
export function parseFlyerMeta(html: string): FlyerMeta {
  const publicationId = html.match(/"publicationId"\s*:\s*"([a-z]{2}_[a-z]{2}_\d+)"/)?.[1] ?? null;
  const $ = cheerio.load(html);
  let expiresOn: string | null = null;
  $('script[type="application/ld+json"]').each((_, el) => {
    for (const item of readJsonLd($(el).contents().text().trim())) {
      if (expiresOn !== null || !isRecord(item)) continue;
      expiresOn = expiryOf(item)?.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? null;
    }
  });
  return { publicationId, expiresOn };
}

/** Downloads a flyer page and reads its meta. */
export async function fetchFlyerMeta(url: string, signal?: AbortSignal): Promise<FlyerMeta> {
  return parseFlyerMeta(await untilAborted(fetchHtml(url), signal));
}

/** A flyer page: all its products and the expiry date. */
export interface FlyerPage {
  products: Product[];
  validUntil: string | null;
}

/** Downloads and reads a flyer page (no cache: the API keeps it). */
export async function fetchFlyerPage(url: string): Promise<FlyerPage> {
  return parseFlyerPage(await fetchHtml(url));
}

/** `promise`, or a rejection as soon as `signal` aborts. */
export function untilAborted<T>(promise: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener('abort', onAbort);
        resolve(value);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      },
    );
  });
}

/** The products answering the searches, with `query` set to the label searched. */
export function filterProducts(page: FlyerPage, queries: NormalizedQuery[]): FlyerPage {
  return {
    validUntil: page.validUntil,
    products: page.products.flatMap((p) => {
      const query = queries.find((q) => matches(p.name, q));
      if (!query) return [];
      const affordable =
        query.maxPrice === undefined || (p.price !== null && p.price <= query.maxPrice);
      return affordable ? [{ ...p, query: query.label }] : [];
    }),
  };
}

/** The items of a JSON-LD script; none if it's empty or not valid JSON. */
const readJsonLd = (text: string): unknown[] => {
  if (!text) return [];
  try {
    return toItems(JSON.parse(text));
  } catch {
    return [];
  }
};

/** The flyer's expiry date, from its Article block. */
const expiryOf = (item: Record<string, unknown>): string | null =>
  item['@type'] === 'Article' && typeof item.expires === 'string' ? item.expires : null;

/** A product of the flyer, from a Product block with a name. */
const productOf = (item: Record<string, unknown>): Product | null => {
  if (!isJsonLdProduct(item)) return null;
  const name = item.name;
  if (typeof name !== 'string' || !name) return null;
  const imageUrl = getStringArray(item.image)[0] ?? null;
  const offers = item.offers;
  const price = isRecord(offers) ? toPrice(offers.price) : null;
  return { name, imageUrl, price };
};

/** Every product (and the expiry date) in the JSON-LD blocks of a flyer page. */
export function parseFlyerPage(html: string): FlyerPage {
  const $ = cheerio.load(html);

  const products: Product[] = [];
  let validUntil: string | null = null;

  $('script[type="application/ld+json"]').each((_, el) => {
    for (const item of readJsonLd($(el).contents().text().trim())) {
      if (!isRecord(item)) continue;
      // The first Article gives the expiry date; it's not a product.
      const expires = validUntil === null ? expiryOf(item) : null;
      if (expires !== null) {
        validUntil = expires;
        continue;
      }
      const product = productOf(item);
      if (product) products.push(product);
    }
  });

  return { products, validUntil };
}
