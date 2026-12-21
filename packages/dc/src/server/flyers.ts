import * as cheerio from 'cheerio';
import type { Category } from '../model/categories.ts';
import { BASE_URL } from '../model/categories.ts';
import { type CompiledRule, matchesRule } from '../model/rules.ts';
import type { Flyer, Product } from '../model/types.ts';
import { absoluteUrl, collapseSpaces, fetchHtml } from './http.ts';

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

const toItems = (data: unknown): unknown[] => (Array.isArray(data) ? data : [data]);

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

/** The products of a flyer (read from its pages) and its expiry date. */
export interface FlyerPage {
  products: Product[];
  validUntil: string | null;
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

/**
 * The products found by the rules, with `query` set to the rule's name. A
 * product found by several rules is there once per rule, each with its own
 * max price; with a max price, products without a price don't pass.
 */
export function filterProducts(page: FlyerPage, rules: readonly CompiledRule[]): FlyerPage {
  return {
    validUntil: page.validUntil,
    products: page.products.flatMap((p) =>
      rules
        .filter(
          (r) =>
            matchesRule(p.name, r.rule) &&
            (r.maxPrice === undefined || (p.price !== null && p.price <= r.maxPrice)),
        )
        .map((r) => ({ ...p, query: r.label })),
    ),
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
