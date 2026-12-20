import { Agent } from 'undici';

import { type PageReading, parseContext, parseReply } from './lines.ts';

/** Not Ollama's usual 11434: another Ollama on this machine would collide (dev ports: 41xx). */
export const OLLAMA_DEFAULT_URL = 'http://127.0.0.1:4102';
export const MODEL = 'qwen3-vl:4b-instruct';

export const PAGE_PROMPT = [
  'Questa è una pagina di un volantino di un supermercato italiano.',
  "Nella prima riga scrivi SPESA o ALTRO. SPESA: nella pagina c'è almeno un cibo, una bevanda, un detersivo, un prodotto per l'igiene, carta per la casa, un prodotto per neonati o per animali. ALTRO: ci sono solo giocattoli, regali, addobbi, piante, pentole e casalinghi, elettrodomestici, elettronica, tessile, abbigliamento o viaggi.",
  'Poi elenca TUTTI i prodotti in offerta, uno per riga, in questo formato:',
  'nome del prodotto con marca e formato | prezzo finale',
  'Il prezzo finale è quello da pagare, il più grande ed evidenziato: non il prezzo barrato o "anziché".',
  'Esempio:',
  'SPESA',
  'AIA Polpettine di Suino 320 g | 3,99',
  'Scrivi solo la prima riga e le righe dei prodotti, senza altro testo. Se la pagina non ha prodotti scrivi NESSUNO.',
].join('\n');

export class OllamaUnavailable extends Error {}

const NOT_STARTED = 'Ollama non è avviato: lancia `bun run dev`';

/**
 * Before the first piece of the answer Ollama loads the model and reads the
 * image: with little free memory that can take longer than undici's default
 * 300 s, so no headers or body timeout. Created on first use (Bun, which runs
 * services/ollama, never reads a page).
 */
let patientAgent: Agent | undefined;
const noTimeouts = () => {
  patientAgent ??= new Agent({ headersTimeout: 0, bodyTimeout: 0 });
  // Same undici major as Node's own fetch; only the type copies (undici, undici-types) differ.
  return patientAgent as unknown as NonNullable<RequestInit['dispatcher']>;
};

/** The chain of causes of a network error, the error itself first. */
function causes(error: unknown): unknown[] {
  const chain: unknown[] = [];
  for (let e = error; e !== undefined && e !== null && !chain.includes(e); ) {
    chain.push(e);
    e = (e as { cause?: unknown }).cause;
  }
  return chain;
}

/** Nothing listens on the port: Ollama is not running. Any other network error means it stopped. */
function networkFailure(error: unknown): OllamaUnavailable {
  const chain = causes(error);
  if (chain.some((e) => (e as { code?: unknown }).code === 'ECONNREFUSED')) {
    return new OllamaUnavailable(NOT_STARTED, { cause: error });
  }
  // The deepest cause says the most ("read ECONNRESET", "other side closed").
  const message = chain
    .map((e) => (e instanceof Error ? e.message : String(e)))
    .filter(Boolean)
    .at(-1);
  return new OllamaUnavailable(`Ollama si è fermato (memoria?): ${message}`, { cause: error });
}

interface ChatChunk {
  message?: { content?: string };
  done?: boolean;
  total_duration?: unknown;
  error?: string;
}

const stopped = (detail: unknown) =>
  new OllamaUnavailable(`Ollama si è fermato (memoria?): ${detail}`);

/** The answer's lines, one JSON object each, as they arrive. */
async function* chunks(body: ReadableStream<Uint8Array>): AsyncGenerator<ChatChunk> {
  const decoder = new TextDecoder();
  let pending = '';
  for await (const bytes of body) {
    pending += decoder.decode(bytes, { stream: true });
    const lines = pending.split('\n');
    pending = lines.pop() ?? '';
    for (const line of lines) if (line.trim()) yield JSON.parse(line) as ChatChunk;
  }
  pending += decoder.decode();
  if (pending.trim()) yield JSON.parse(pending) as ChatChunk;
}

/**
 * Whether the page says ALTRO and lists products; null until that is known. ALTRO
 * then NESSUNO is a page without products, which does not count as ALTRO: so after
 * ALTRO the second non-empty line has to arrive whole too.
 */
const saysOther = (content: string): boolean | null => {
  // The last piece is the line still arriving.
  const lines = content
    .split('\n')
    .slice(0, -1)
    .filter((line) => line.trim() !== '');
  const [first, second] = lines;
  if (first === undefined) return null;
  if (parseContext(first) !== 'other') return false;
  if (second === undefined) return null;
  return parseContext(second) !== 'none';
};

/**
 * Reads one flyer page (a JPEG) with the local model: the page's context from
 * the first line of the answer, then its products. The answer is read as it
 * arrives; with `stopOnOther`, a page whose first line says ALTRO stops the
 * request there, without its products.
 */
export async function readPage(
  jpeg: Uint8Array,
  opts: {
    url: string;
    signal?: AbortSignal | undefined;
    fetch?: typeof fetch;
    stopOnOther?: boolean;
  },
): Promise<PageReading> {
  // Our own controller, to drop the request on ALTRO; the caller's signal aborts it too.
  const request = new AbortController();
  const onAbort = () => request.abort(opts.signal?.reason);
  if (opts.signal?.aborted) onAbort();
  opts.signal?.addEventListener('abort', onAbort, { once: true });
  try {
    return await read(jpeg, opts, request);
  } catch (error) {
    // A cancelled read is not an Ollama failure: rethrow the signal's reason.
    if (opts.signal?.aborted) throw opts.signal.reason;
    throw error instanceof OllamaUnavailable ? error : networkFailure(error);
  } finally {
    opts.signal?.removeEventListener('abort', onAbort);
  }
}

async function read(
  jpeg: Uint8Array,
  opts: { url: string; fetch?: typeof fetch; stopOnOther?: boolean },
  request: AbortController,
): Promise<PageReading> {
  const body = await send(jpeg, opts, request.signal);
  const reading = await readAnswer(body, opts.stopOnOther ?? false);
  if (reading) return reading;
  // readAnswer has let go of the answer: now the request can go, and Ollama stops writing.
  request.abort();
  return { context: 'other', products: [] };
}

/** Sends the page; the answer's body, or why Ollama cannot answer. */
async function send(
  jpeg: Uint8Array,
  opts: { url: string; fetch?: typeof fetch },
  signal: AbortSignal,
): Promise<ReadableStream<Uint8Array>> {
  const init: RequestInit = {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    signal,
    body: JSON.stringify({
      model: MODEL,
      stream: true,
      keep_alive: '10m',
      options: { temperature: 0, num_ctx: 4096, num_predict: 1200 },
      messages: [
        { role: 'user', content: PAGE_PROMPT, images: [Buffer.from(jpeg).toString('base64')] },
      ],
    }),
  };
  const url = `${opts.url}/api/chat`;
  const response = opts.fetch
    ? await opts.fetch(url, init)
    : await fetch(url, { ...init, dispatcher: noTimeouts() });
  if (response.ok && response.body) return response.body;
  const body = (await response.json().catch(() => ({}))) as ChatChunk;
  if (response.status === 404 && body.error?.includes('not found')) {
    throw new OllamaUnavailable('Modello non trovato: lancia `bun run dev:bootstrap`');
  }
  throw stopped(body.error ?? response.status);
}

/** The page read from the answer; null, without reading on, when `stopOnOther` and the first line says ALTRO. */
async function readAnswer(
  body: ReadableStream<Uint8Array>,
  stopOnOther: boolean,
): Promise<PageReading | null> {
  let content = '';
  let checked = !stopOnOther;
  for await (const chunk of chunks(body)) {
    if (chunk.error) throw stopped(chunk.error);
    content += chunk.message?.content ?? '';
    const other = checked ? false : saysOther(content);
    if (other) return null;
    if (other === false) checked = true;
    if (chunk.done) {
      if (typeof chunk.total_duration !== 'number') throw stopped('risposta interrotta');
      return parseReply(content);
    }
  }
  throw stopped('risposta interrotta');
}

/** null when Ollama answers, otherwise why the queue cannot read pages now. */
export async function ollamaReady(opts: {
  url: string;
  fetch?: typeof fetch;
}): Promise<string | null> {
  let response: Response;
  try {
    response = await (opts.fetch ?? fetch)(`${opts.url}/api/version`);
  } catch {
    return NOT_STARTED;
  }
  return response.ok ? null : `Ollama non risponde (${response.status})`;
}

/** Frees the model from memory. Never rejects: a failure is only logged. */
export async function unloadModel(opts: { url: string; fetch?: typeof fetch }): Promise<void> {
  try {
    await (opts.fetch ?? fetch)(`${opts.url}/api/generate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: MODEL, keep_alive: 0 }),
    });
  } catch (error) {
    console.warn(`Ollama: modello non scaricato dalla memoria (${String(error)})`);
  }
}

/**
 * Bytes taken by our model if Ollama has it loaded (`/api/ps`): memory the next
 * page can reuse. Any failure counts as nothing loaded.
 */
export async function loadedModelBytes(opts: {
  url: string;
  fetch?: typeof fetch;
}): Promise<number> {
  try {
    const response = await (opts.fetch ?? fetch)(`${opts.url}/api/ps`);
    if (!response.ok) return 0;
    const body = (await response.json()) as { models?: unknown };
    if (!Array.isArray(body.models)) return 0;
    let bytes = 0;
    for (const m of body.models as { name?: unknown; model?: unknown; size?: unknown }[]) {
      if ((m.name === MODEL || m.model === MODEL) && Number.isFinite(m.size)) {
        bytes += m.size as number;
      }
    }
    return bytes;
  } catch {
    return 0;
  }
}
