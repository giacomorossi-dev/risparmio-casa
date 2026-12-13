// The viewer's page list and image choice, with a fake getJson (no request leaves).
import { afterEach, expect, it } from 'vitest';
import { fetchImage, type GetJson, listPages, pickImage, VIEWER_API } from './viewer.ts';

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const HEAD = `${VIEWER_API}/it_it/998283/1`;
const G1 = 'shopfully-publication-api.global.ssl.fastly.net/publication_pages/it_it/998283/1';
const G2 = 'shopfully-publication-api.global.ssl.fastly.net/publication_pages/it_it/998283/2';

const img = (type: string, width: number, height: number, ext: string) => ({
  type,
  width,
  height,
  pageRepresentation: { resourcePath: `media.example/p_${width}x${height}.${ext}` },
});
const pageEntry = (pageNumber: number) => ({
  pageNumber,
  pageRepresentationDescriptors: [img('image', 1200, 2036, 'jpeg')],
});

function fake(responses: Record<string, unknown>) {
  const calls: string[] = [];
  const getJson: GetJson = async (url) => {
    calls.push(url);
    if (!(url in responses)) throw new Error(`unexpected ${url}`);
    return responses[url];
  };
  return { calls, getJson };
}

const head = (parts: [string, number][], numberOfPages = 70) => ({
  publicationDescriptor: {
    numberOfPages,
    pageDescriptors: parts.map(([bundlePath, bundlePart]) => ({ bundlePath, bundlePart })),
  },
});

it('un gruppo si chiede una volta sola; le pagine in ordine', async () => {
  const { calls, getJson } = fake({
    [HEAD]: head([
      [G1, 1],
      [G1, 2],
      [G2, 11],
    ]),
    [`https://${G1}?format=all`]: {
      '2': pageEntry(2),
      '1': pageEntry(1),
      publicationDescriptor: { numberOfPages: 70 },
    },
    [`https://${G2}?format=all`]: { '11': pageEntry(11) },
  });
  const pages = await listPages('it_it_998283', undefined, getJson);
  expect(calls).toEqual([HEAD, `https://${G1}?format=all`, `https://${G2}?format=all`]);
  expect(pages.map((p) => p.page)).toEqual([1, 2, 11]);
  expect(pages[0]?.imageUrl).toBe('https://media.example/p_1200x2036.jpeg');
});

it('pagine doppie contano una volta; vale il numero restituito, non numberOfPages', async () => {
  const { getJson } = fake({
    [HEAD]: head(
      [
        [G1, 1],
        [G2, 2],
      ],
      70,
    ),
    [`https://${G1}?format=all`]: { '1': pageEntry(1), '2': pageEntry(2) },
    [`https://${G2}?format=all`]: { '2': pageEntry(2) },
  });
  const pages = await listPages('it_it_998283', undefined, getJson);
  expect(pages.map((p) => p.page)).toEqual([1, 2]);
});

it('nessuna pagina restituita → []', async () => {
  const { getJson } = fake({ [HEAD]: head([[G1, 1]]), [`https://${G1}?format=all`]: {} });
  expect(await listPages('it_it_998283', undefined, getJson)).toEqual([]);
});

it('pickImage: il JPEG più piccolo che arriva a 1024', () => {
  const url = pickImage([
    img('image', 1200, 2036, 'webp'),
    img('image', 560, 950, 'webp'),
    img('image', 128, 217, 'jpeg'),
    img('image', 560, 950, 'jpeg'),
    img('image', 1200, 2036, 'jpeg'),
  ]);
  expect(url).toBe('https://media.example/p_1200x2036.jpeg');
  // A JPEG wins even when a smaller-but-sufficient WebP exists.
  expect(pickImage([img('image', 1100, 1900, 'webp'), img('image', 1200, 2036, 'jpeg')])).toBe(
    'https://media.example/p_1200x2036.jpeg',
  );
});

it('pickImage: JPEG tutti sotto 1024 battono un WebP grande', () => {
  expect(pickImage([img('image', 1200, 2036, 'webp'), img('image', 560, 950, 'jpeg')])).toBe(
    'https://media.example/p_560x950.jpeg',
  );
});

it('pickImage: solo JPEG piccoli → il più grande; solo WebP → stessa regola; niente → null', () => {
  expect(pickImage([img('image', 128, 217, 'jpg'), img('image', 560, 950, 'jpeg')])).toBe(
    'https://media.example/p_560x950.jpeg',
  );
  expect(
    pickImage([
      img('image', 560, 950, 'webp'),
      img('image', 1100, 1900, 'webp'),
      img('image', 2000, 3000, 'webp'),
    ]),
  ).toBe('https://media.example/p_1100x1900.webp');
  expect(pickImage([img('video', 1200, 2000, 'mp4')])).toBeNull();
  expect(pickImage([])).toBeNull();
  expect(pickImage(undefined)).toBeNull();
});

it('codice della pubblicazione non valido → errore, nessuna richiesta', async () => {
  const { calls, getJson } = fake({});
  await expect(listPages('998283', undefined, getJson)).rejects.toThrow(
    'Codice della pubblicazione non valido: 998283',
  );
  expect(calls).toEqual([]);
});

it('fetchImage returns the bytes and throws HttpError on a bad status', async () => {
  globalThis.fetch = (async (input: string | URL | Request) =>
    String(input).endsWith('/ok.jpeg')
      ? new Response(new Uint8Array([1, 2, 3]))
      : new Response('no', { status: 404 })) as unknown as typeof fetch;
  expect([...(await fetchImage('https://media.example/ok.jpeg'))]).toEqual([1, 2, 3]);
  await expect(fetchImage('https://media.example/missing.jpeg')).rejects.toMatchObject({
    status: 404,
  });
});

it('a page whose only image is not pickable is skipped', async () => {
  const { getJson } = fake({
    [HEAD]: head([[G1, 1]]),
    [`https://${G1}?format=all`]: {
      '1': pageEntry(1),
      '2': { pageNumber: 2, pageRepresentationDescriptors: [img('video', 1200, 2000, 'mp4')] },
    },
  });
  const pages = await listPages('it_it_998283', undefined, getJson);
  expect(pages.map((p) => p.page)).toEqual([1]);
});

it('the signal reaches getJson for the descriptor and the bundle calls', async () => {
  const signals: (AbortSignal | undefined)[] = [];
  const responses: Record<string, unknown> = {
    [HEAD]: head([[G1, 1]]),
    [`https://${G1}?format=all`]: { '1': pageEntry(1) },
  };
  const getJson: GetJson = async (url, signal) => {
    signals.push(signal);
    return responses[url];
  };
  const signal = new AbortController().signal;
  await listPages('it_it_998283', signal, getJson);
  expect(signals).toEqual([signal, signal]);
});
