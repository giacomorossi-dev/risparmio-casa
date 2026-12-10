// La ricerca in streaming su un server vero (senza DB né rete: dipendenze finte).
import type { ScrapeMessage } from '@rc/dc/model';
import { afterEach, describe, expect, it } from 'vitest';

import { fakeDeps, listen, testApp } from './test-app.ts';

let produced = 0;
let finished: Promise<void> = Promise.resolve();

async function* slowSearch(): AsyncGenerator<ScrapeMessage> {
  let done!: () => void;
  finished = new Promise<void>((resolve) => {
    done = resolve;
  });
  try {
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 30));
      produced++;
      yield { flyerError: { name: `f${i}`, url: '', error: 'x' } };
    }
  } finally {
    done();
  }
}

const withTimeout = (p: Promise<void>, ms: number) =>
  Promise.race([
    p,
    new Promise<void>((_, reject) =>
      setTimeout(() => reject(new Error('il finally del generatore non è girato')), ms),
    ),
  ]);

const place = { name: 'Rimini', zip: null, lat: 44, lng: 12 };
const closers: Array<() => Promise<void>> = [];

const start = async () => {
  produced = 0;
  const server = await listen(testApp(fakeDeps({ search: slowSearch })));
  closers.push(server.close);
  const post = (
    path: string,
    body: string,
    headers: Record<string, string> = {},
    signal?: AbortSignal,
  ) =>
    fetch(`${server.base}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body,
      ...(signal && { signal }),
    });
  return { post };
};

afterEach(async () => {
  await Promise.all(closers.splice(0).map((close) => close()));
});

describe('POST /search', () => {
  it('JSON malformato: errore JSON corto, senza stack', async () => {
    const { post } = await start();
    const res = await post('/search', '{oops');
    expect(res.status).toBe(400);
    const text = await res.text();
    expect(JSON.parse(text)).toHaveProperty('message');
    expect(text).not.toContain(' at ');
  });

  it('insegne e prodotti devono essere liste; prezzi numeri', async () => {
    const { post } = await start();
    for (const body of [
      { place, flyers: 'conad', products: [] },
      { place, flyers: [], products: [{ name: 3 }] },
      { place, flyers: [], products: [{ name: 'latte', maxPrice: 'abc' }] },
      { place: { lat: 'x', lng: 1 }, flyers: [], products: [] },
      { flyers: [], products: [] },
    ]) {
      const res = await post('/search', JSON.stringify(body));
      expect(res.status).toBe(400);
    }
  });

  it('rifiutata se la manda un altro sito', async () => {
    const { post } = await start();
    const res = await post('/search', JSON.stringify({ place, flyers: [], products: [] }), {
      'sec-fetch-site': 'cross-site',
    });
    expect(res.status).toBe(403);
  });

  it('un client che resta connesso riceve tutta la ricerca', async () => {
    const { post } = await start();
    const res = await post('/search', JSON.stringify({ place, flyers: [], products: [] }));
    expect(res.headers.get('content-type')).toContain('application/x-ndjson');
    expect(res.headers.get('cache-control')).toBe('no-cache');
    expect(res.headers.get('x-accel-buffering')).toBe('no');
    const lines = (await res.text()).trim().split('\n');
    expect(lines).toHaveLength(30);
    expect(JSON.parse(lines[0] ?? '')).toHaveProperty('flyerError');
  });

  it('un errore del generatore diventa una riga { error }', async () => {
    const server = await listen(
      testApp(
        fakeDeps({
          // biome-ignore lint/correctness/useYield: lancia subito
          search: async function* () {
            throw new Error('boom');
          },
        }),
      ),
    );
    closers.push(server.close);
    const res = await fetch(`${server.base}/search`, {
      method: 'POST',
      body: JSON.stringify({ place, flyers: [], products: [] }),
    });
    expect(JSON.parse((await res.text()).trim())).toEqual({ error: 'Error: boom' });
  });

  it('la ricerca si ferma se il client si disconnette', async () => {
    const { post } = await start();
    const abort = new AbortController();
    const res = await post(
      '/search',
      JSON.stringify({ place, flyers: [], products: [] }),
      {},
      abort.signal,
    );
    const reader = res.body?.getReader();
    await reader?.read();
    await reader?.read();
    abort.abort();
    await withTimeout(finished, 2000);
    expect(produced).toBeLessThan(30);
  });

  it('la ricerca si ferma quando la pagina la annulla (text/plain)', async () => {
    const { post } = await start();
    const res = await post(
      '/search',
      JSON.stringify({ place, flyers: [], products: [], searchId: 's-1' }),
    );
    const reader = res.body?.getReader();
    await reader?.read();
    const cancel = await post('/search/cancel', JSON.stringify({ searchId: 's-1' }), {
      'content-type': 'text/plain',
      'sec-fetch-site': 'same-site',
    });
    expect(cancel.status).toBe(204);
    await withTimeout(finished, 2000);
    expect(produced).toBeLessThan(30);
  });
});
