import { Agent } from 'undici';

import { parseLines, type ReadProduct } from './lines.ts';

/** Not Ollama's usual 11434: another Ollama on this machine would collide (dev ports: 41xx). */
export const OLLAMA_DEFAULT_URL = 'http://127.0.0.1:4102';
export const MODEL = 'qwen3-vl:4b-instruct';

export const PAGE_PROMPT = [
  'Questa è una pagina di un volantino di un supermercato italiano.',
  'Elenca TUTTI i prodotti in offerta, uno per riga, in questo formato:',
  'nome del prodotto con marca e formato | prezzo finale',
  'Il prezzo finale è quello da pagare, il più grande ed evidenziato: non il prezzo barrato o "anziché".',
  'Esempio:',
  'AIA Polpettine di Suino 320 g | 3,99',
  'Scrivi solo le righe dei prodotti, senza altro testo. Se la pagina non ha prodotti scrivi NESSUNO.',
].join('\n');

export class OllamaUnavailable extends Error {}

const NOT_STARTED = 'Ollama non è avviato: lancia `bun run dev`';

/**
 * Without a streamed reply `/api/chat` sends its headers only at the end: a page
 * can take longer than undici's default 300 s, so no headers or body timeout.
 * Created on first use (Bun, which runs services/ollama, never reads a page).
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

interface ChatReply {
  message?: { content?: string };
  total_duration?: unknown;
  error?: string;
}

/** Reads the products of one flyer page (a JPEG) with the local model. */
export async function readPage(
  jpeg: Uint8Array,
  opts: { url: string; signal?: AbortSignal | undefined; fetch?: typeof fetch },
): Promise<ReadProduct[]> {
  let response: Response;
  try {
    const init: RequestInit = {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      signal: opts.signal ?? null,
      body: JSON.stringify({
        model: MODEL,
        stream: false,
        keep_alive: '10m',
        options: { temperature: 0, num_ctx: 4096, num_predict: 1200 },
        messages: [
          { role: 'user', content: PAGE_PROMPT, images: [Buffer.from(jpeg).toString('base64')] },
        ],
      }),
    };
    const url = `${opts.url}/api/chat`;
    response = opts.fetch
      ? await opts.fetch(url, init)
      : await fetch(url, { ...init, dispatcher: noTimeouts() });
  } catch (error) {
    // A cancelled read is not an Ollama failure: rethrow the signal's reason.
    if (opts.signal?.aborted) throw opts.signal.reason;
    throw networkFailure(error);
  }

  const body = (await response.json().catch(() => ({}))) as ChatReply;
  if (opts.signal?.aborted) throw opts.signal.reason;
  if (response.status === 404 && body.error?.includes('not found')) {
    throw new OllamaUnavailable('Modello non trovato: lancia `bun run dev:bootstrap`');
  }
  if (!response.ok || typeof body.total_duration !== 'number') {
    throw new OllamaUnavailable(`Ollama si è fermato (memoria?): ${body.error ?? response.status}`);
  }
  return parseLines(body.message?.content ?? '');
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
