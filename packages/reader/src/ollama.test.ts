import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  loadedModelBytes,
  MODEL,
  OllamaUnavailable,
  ollamaReady,
  PAGE_PROMPT,
  readPage,
  unloadModel,
} from './ollama';

const URL_ = 'http://ollama.test';
const jpeg = new Uint8Array([1, 2, 3, 250]);

const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

/**
 * Ollama's streamed answer: one NDJSON line per piece of content, then the line
 * with `done` and the timings. The bytes arrive in chunks of `size`, which split
 * JSON lines, words and multi-byte letters. `open` leaves the stream unfinished;
 * `signal` errors it on abort, like fetch does with a real body.
 */
const streamed = (
  parts: string[],
  opts: { done?: boolean; open?: boolean; size?: number; signal?: AbortSignal | null } = {},
) => {
  const lines = parts.map((content) =>
    JSON.stringify({ message: { role: 'assistant', content }, done: false }),
  );
  if (opts.done ?? true) {
    lines.push(JSON.stringify({ message: { content: '' }, done: true, total_duration: 123 }));
  }
  const bytes = new TextEncoder().encode(lines.map((line) => `${line}\n`).join(''));
  const size = opts.size ?? 7;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (let i = 0; i < bytes.length; i += size) controller.enqueue(bytes.slice(i, i + size));
      if (!opts.open) controller.close();
      opts.signal?.addEventListener('abort', () => controller.error(opts.signal?.reason));
    },
  });
  return new Response(body, { status: 200, headers: { 'content-type': 'application/x-ndjson' } });
};

/** A fetch that answers with `streamed(parts, opts)` and keeps the request it got. */
const streamingFetch = (parts: string[], opts: Parameters<typeof streamed>[1] = {}) => {
  const calls: RequestInit[] = [];
  const fetchMock = (async (_u: unknown, init: RequestInit) => {
    calls.push(init);
    return streamed(parts, { signal: init.signal ?? null, ...opts });
  }) as unknown as typeof fetch;
  return { fetchMock, calls };
};

/** An error like Node's socket errors: a message and a `code`. */
const netError = (message: string, code: string) => Object.assign(new Error(message), { code });

afterEach(() => vi.restoreAllMocks());

describe('readPage', () => {
  it('manda modello, opzioni, prompt e immagine come da spec, con la risposta in flusso', async () => {
    const fetchMock = vi.fn(async (_u: unknown, _i?: unknown) => streamed(['SPESA\nLatte | 1,19']));
    await readPage(jpeg, { url: URL_, fetch: fetchMock as unknown as typeof fetch });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${URL_}/api/chat`);
    expect(init.method).toBe('POST');
    expect(JSON.parse(init.body as string)).toEqual({
      model: MODEL,
      stream: true,
      keep_alive: '10m',
      options: { temperature: 0, num_ctx: 4096, num_predict: 1200 },
      messages: [
        { role: 'user', content: PAGE_PROMPT, images: [Buffer.from(jpeg).toString('base64')] },
      ],
    });
  });

  it('legge la risposta a pezzi: contesto e prodotti', async () => {
    const { fetchMock } = streamingFetch([
      'SP',
      'ESA\nAIA Polpettine 320 g | 3',
      ',99\nCaffè | 2,49\n',
    ]);
    expect(await readPage(jpeg, { url: URL_, fetch: fetchMock })).toEqual({
      context: 'groceries',
      products: [
        { name: 'AIA Polpettine 320 g', price: 3.99 },
        { name: 'Caffè', price: 2.49 },
      ],
    });
  });

  it('ALTRO con stopOnOther: interrompe la richiesta senza leggere i prodotti', async () => {
    const { fetchMock, calls } = streamingFetch(['\n', 'ALT', 'RO\nLego City | 29', ',99\nPista'], {
      done: false,
      open: true,
    });
    expect(await readPage(jpeg, { url: URL_, fetch: fetchMock, stopOnOther: true })).toEqual({
      context: 'other',
      products: [],
    });
    expect(calls[0]?.signal?.aborted).toBe(true);
  });

  it('ALTRO e poi NESSUNO con stopOnOther: pagina senza prodotti, letta fino in fondo', async () => {
    const { fetchMock, calls } = streamingFetch(['ALT', 'RO\nNESS', 'UNO']);
    expect(await readPage(jpeg, { url: URL_, fetch: fetchMock, stopOnOther: true })).toEqual({
      context: 'none',
      products: [],
    });
    expect(calls[0]?.signal?.aborted).toBe(false);
  });

  it('ALTRO con stopOnOther aspetta la seconda riga intera prima di decidere', async () => {
    // La seconda riga non arriva mai intera: la risposta finisce e vale ALTRO senza interruzioni.
    const { fetchMock, calls } = streamingFetch(['ALTRO\n', 'NESS']);
    expect(await readPage(jpeg, { url: URL_, fetch: fetchMock, stopOnOther: true })).toEqual({
      context: 'other',
      products: [],
    });
    expect(calls[0]?.signal?.aborted).toBe(false);
  });

  it('ALTRO senza stopOnOther: legge fino in fondo', async () => {
    const { fetchMock, calls } = streamingFetch(['ALTRO\n', 'Lego City | 29,99\n']);
    expect(await readPage(jpeg, { url: URL_, fetch: fetchMock })).toEqual({
      context: 'other',
      products: [{ name: 'Lego City', price: 29.99 }],
    });
    expect(calls[0]?.signal?.aborted).toBe(false);
  });

  it('SPESA con stopOnOther: legge fino in fondo', async () => {
    const { fetchMock } = streamingFetch(['SPESA\n', 'Latte | 1,19\n']);
    expect(await readPage(jpeg, { url: URL_, fetch: fetchMock, stopOnOther: true })).toEqual({
      context: 'groceries',
      products: [{ name: 'Latte', price: 1.19 }],
    });
  });

  it('NESSUNO senza a capo e poi done: contesto nessuno', async () => {
    const { fetchMock } = streamingFetch(['NESS', 'UNO']);
    expect(await readPage(jpeg, { url: URL_, fetch: fetchMock, stopOnOther: true })).toEqual({
      context: 'none',
      products: [],
    });
  });

  it('flusso finito senza done → "Ollama si è fermato (memoria?): risposta interrotta"', async () => {
    const { fetchMock } = streamingFetch(['SPESA\nLatte | 1,19\n'], { done: false });
    const err = await readPage(jpeg, { url: URL_, fetch: fetchMock }).catch((e) => e);
    expect(err).toBeInstanceOf(OllamaUnavailable);
    expect(err.message).toBe('Ollama si è fermato (memoria?): risposta interrotta');
  });

  it('una riga con error nel flusso → OllamaUnavailable col messaggio', async () => {
    const fetchMock = (async () =>
      new Response(
        `${JSON.stringify({ message: { content: 'SPESA\n' }, done: false })}\n${JSON.stringify({ error: 'model runner has unexpectedly stopped' })}\n`,
        { status: 200 },
      )) as unknown as typeof fetch;
    const err = await readPage(jpeg, { url: URL_, fetch: fetchMock }).catch((e) => e);
    expect(err).toBeInstanceOf(OllamaUnavailable);
    expect(err.message).toBe(
      'Ollama si è fermato (memoria?): model runner has unexpectedly stopped',
    );
  });

  it('connessione chiusa durante la risposta → "Ollama si è fermato (memoria?): …" col messaggio della causa', async () => {
    const fetchMock = (async () =>
      new Response(
        new ReadableStream({
          start(controller) {
            controller.enqueue(new TextEncoder().encode('{"message":{"content":"SPESA\\n"}}\n'));
            controller.error(
              new TypeError('terminated', {
                cause: netError('other side closed', 'UND_ERR_SOCKET'),
              }),
            );
          },
        }),
        { status: 200 },
      )) as unknown as typeof fetch;
    const err = await readPage(jpeg, { url: URL_, fetch: fetchMock }).catch((e) => e);
    expect(err).toBeInstanceOf(OllamaUnavailable);
    expect(err.message).toBe('Ollama si è fermato (memoria?): other side closed');
  });

  it('Ollama spento (ECONNREFUSED) → OllamaUnavailable "Ollama non è avviato: lancia `bun run dev`"', async () => {
    const refused = netError('connect ECONNREFUSED 127.0.0.1:4102', 'ECONNREFUSED');
    for (const cause of [refused, new Error('connessione', { cause: refused })]) {
      const fetchMock = (async () => {
        throw new TypeError('fetch failed', { cause });
      }) as unknown as typeof fetch;
      const err = await readPage(jpeg, { url: URL_, fetch: fetchMock }).catch((e) => e);
      expect(err).toBeInstanceOf(OllamaUnavailable);
      expect(err.message).toBe('Ollama non è avviato: lancia `bun run dev`');
    }
  });

  it('altro errore di rete (ECONNRESET) → "Ollama si è fermato (memoria?): …" col messaggio della causa', async () => {
    const fetchMock = (async () => {
      throw new TypeError('fetch failed', { cause: netError('read ECONNRESET', 'ECONNRESET') });
    }) as unknown as typeof fetch;
    const err = await readPage(jpeg, { url: URL_, fetch: fetchMock }).catch((e) => e);
    expect(err).toBeInstanceOf(OllamaUnavailable);
    expect(err.message).toBe('Ollama si è fermato (memoria?): read ECONNRESET');
  });

  it('modello mancante → "Modello non trovato: lancia `bun run dev:bootstrap`"', async () => {
    const fetchMock = (async () =>
      reply(404, { error: `model '${MODEL}' not found` })) as unknown as typeof fetch;
    const err = await readPage(jpeg, { url: URL_, fetch: fetchMock }).catch((e) => e);
    expect(err).toBeInstanceOf(OllamaUnavailable);
    expect(err.message).toBe('Modello non trovato: lancia `bun run dev:bootstrap`');
  });

  it('modello chiuso prima di rispondere → OllamaUnavailable col messaggio o lo stato', async () => {
    const crashed = (async () =>
      reply(500, { error: 'model runner has unexpectedly stopped' })) as unknown as typeof fetch;
    const e1 = await readPage(jpeg, { url: URL_, fetch: crashed }).catch((e) => e);
    expect(e1).toBeInstanceOf(OllamaUnavailable);
    expect(e1.message).toBe(
      'Ollama si è fermato (memoria?): model runner has unexpectedly stopped',
    );

    const bare = (async () => new Response('', { status: 502 })) as unknown as typeof fetch;
    const e2 = await readPage(jpeg, { url: URL_, fetch: bare }).catch((e) => e);
    expect(e2).toBeInstanceOf(OllamaUnavailable);
    expect(e2.message).toBe('Ollama si è fermato (memoria?): 502');
  });

  it('annullato → rilancia il motivo, non OllamaUnavailable', async () => {
    const reason = new Error('annullata dall’utente');
    const abortedFirst = new AbortController();
    abortedFirst.abort(reason);
    const rejecting = (async () => {
      throw new TypeError('fetch failed');
    }) as unknown as typeof fetch;
    await expect(
      readPage(jpeg, { url: URL_, signal: abortedFirst.signal, fetch: rejecting }),
    ).rejects.toBe(reason);

    // Aborted while the request is in flight.
    const ctrl = new AbortController();
    const midCall = ((_u: unknown, init: RequestInit) =>
      new Promise((_res, rej) => {
        init.signal?.addEventListener('abort', () => rej(init.signal?.reason));
        queueMicrotask(() => ctrl.abort(reason));
      })) as unknown as typeof fetch;
    await expect(readPage(jpeg, { url: URL_, signal: ctrl.signal, fetch: midCall })).rejects.toBe(
      reason,
    );

    // Aborted while the answer is arriving.
    const reading = new AbortController();
    const { fetchMock } = streamingFetch(['SPESA\nLatte'], { done: false, open: true });
    const page = readPage(jpeg, { url: URL_, signal: reading.signal, fetch: fetchMock });
    setTimeout(() => reading.abort(reason), 5);
    await expect(page).rejects.toBe(reason);
  });
});

describe('unloadModel', () => {
  it('unloadModel chiede keep_alive 0; con Ollama spento non rifiuta', async () => {
    const fetchMock = vi.fn(async (_u: unknown, _i?: unknown) => reply(200, {}));
    await unloadModel({ url: URL_, fetch: fetchMock as unknown as typeof fetch });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${URL_}/api/generate`);
    expect(JSON.parse(init.body as string)).toEqual({ model: MODEL, keep_alive: 0 });

    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const down = (async () => {
      throw new TypeError('fetch failed');
    }) as unknown as typeof fetch;
    await expect(unloadModel({ url: URL_, fetch: down })).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
  });
});

describe('loadedModelBytes', () => {
  it('somma la memoria del nostro modello fra quelli caricati (/api/ps)', async () => {
    const fetchMock = vi.fn(async (_u: unknown, _i?: unknown) =>
      reply(200, {
        models: [
          { name: MODEL, model: MODEL, size: 6_000_000_000 },
          { name: 'altro:1b', model: 'altro:1b', size: 1_000_000_000 },
          { name: 'copia', model: MODEL, size: 500 },
        ],
      }),
    );
    expect(await loadedModelBytes({ url: URL_, fetch: fetchMock as unknown as typeof fetch })).toBe(
      6_000_000_500,
    );
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`${URL_}/api/ps`);
  });

  it('nessun modello caricato o qualunque errore → 0', async () => {
    const answers = [
      async () => reply(200, { models: [] }),
      async () => reply(500, { error: 'boh' }),
      async () => new Response('non json', { status: 200 }),
      async () => reply(200, { models: [{ name: MODEL, size: 'tanto' }] }),
      async () => {
        throw new TypeError('fetch failed');
      },
    ];
    for (const answer of answers) {
      expect(await loadedModelBytes({ url: URL_, fetch: answer as unknown as typeof fetch })).toBe(
        0,
      );
    }
  });
});

describe('ollamaReady', () => {
  it('Ollama risponde → null; rifiutato → "non è avviato"; altro stato → "non risponde"', async () => {
    const up = vi.fn(async (_u: unknown, _i?: unknown) => reply(200, { version: '0.40.4' }));
    expect(await ollamaReady({ url: URL_, fetch: up as unknown as typeof fetch })).toBeNull();
    expect(up.mock.calls[0]?.[0]).toBe(`${URL_}/api/version`);

    const down = (async () => {
      throw new TypeError('fetch failed');
    }) as unknown as typeof fetch;
    expect(await ollamaReady({ url: URL_, fetch: down })).toBe(
      'Ollama non è avviato: lancia `bun run dev`',
    );

    const busy = (async () => reply(503, {})) as unknown as typeof fetch;
    expect(await ollamaReady({ url: URL_, fetch: busy })).toBe('Ollama non risponde (503)');
  });
});
