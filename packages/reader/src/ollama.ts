import { parseLines, type ReadProduct } from './lines.ts';

export const OLLAMA_DEFAULT_URL = 'http://127.0.0.1:11434';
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
  const doFetch = opts.fetch ?? fetch;
  let response: Response;
  try {
    response = await doFetch(`${opts.url}/api/chat`, {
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
    });
  } catch (error) {
    // A cancelled search is not an Ollama failure: rethrow the signal's reason.
    if (opts.signal?.aborted) throw opts.signal.reason;
    throw new OllamaUnavailable('Ollama non è avviato: lancia `bun run dev`', { cause: error });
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
