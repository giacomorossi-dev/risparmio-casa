import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import type { Flyer, Place, ProductQuery, ScrapeMessage } from '@rc/dc/model';
import { HTTPException } from 'hono/http-exception';
import { stream } from 'hono/streaming';

import type { UserContext } from '../../lib/user.ts';
import { defaultVolantiniDeps, type VolantiniDeps } from './deps.ts';
import {
  VolantiniCatalogStatusSchema,
  VolantiniErrorSchema,
  VolantiniPlaceSchema,
  VolantiniPlaceSuggestionSchema,
  VolantiniPlacesQuerySchema,
  VolantiniRetailerSchema,
  VolantiniReverseQuerySchema,
  VolantiniSearchBodySchema,
} from './schemas.ts';

const json = <T extends z.ZodTypeAny>(schema: T, description: string) => ({
  content: { 'application/json': { schema } },
  description,
});

const errorResponse = (description: string) => json(VolantiniErrorSchema, description);

const placesRoute = createRoute({
  method: 'get',
  path: '/places',
  request: { query: VolantiniPlacesQuerySchema },
  responses: {
    200: json(z.array(VolantiniPlaceSuggestionSchema), 'Suggerimenti di località'),
    502: errorResponse('Il servizio di ricerca località non risponde'),
  },
});

const reverseRoute = createRoute({
  method: 'get',
  path: '/places/reverse',
  request: { query: VolantiniReverseQuerySchema },
  responses: {
    200: json(VolantiniPlaceSchema, 'La località'),
    400: errorResponse('lat e lng sono obbligatori'),
    404: errorResponse('Nessuna località trovata'),
    502: errorResponse('Il servizio di ricerca località non risponde'),
  },
});

const retailersRoute = createRoute({
  method: 'get',
  path: '/retailers',
  responses: { 200: json(z.array(VolantiniRetailerSchema), 'Elenco delle insegne') },
});

const statusRoute = createRoute({
  method: 'get',
  path: '/retailers/status',
  responses: { 200: json(VolantiniCatalogStatusSchema, "Stato dell'elenco delle insegne") },
});

const updateRoute = createRoute({
  method: 'post',
  path: '/retailers/update',
  responses: {
    200: json(VolantiniCatalogStatusSchema, "Stato dell'elenco dopo l'avvio dell'aggiornamento"),
    403: errorResponse('Richiesta da un altro sito'),
  },
});

const reply = (status: number, message: string) => ({ code: status, message });

/** Legge e controlla il corpo di POST /search; errori brevi in JSON, mai uno stack. */
const readSearchBody = async (text: string) => {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new HTTPException(400, { message: 'JSON non valido' });
  }
  const parsed = VolantiniSearchBodySchema.safeParse(raw);
  if (!parsed.success) {
    throw new HTTPException(400, {
      message: 'place con lat/lng, flyers e products come liste sono obbligatori',
    });
  }
  return {
    searchId: parsed.data.searchId,
    place: parsed.data.place as unknown as Place,
    retailers: parsed.data.flyers as unknown as Flyer[],
    products: parsed.data.products as ProductQuery[],
  };
};

/** Scrive le righe NDJSON; un errore del generatore diventa l'ultima riga `{ error }`. */
const writeLines = async (
  out: { write: (line: string) => Promise<unknown> },
  messages: AsyncGenerator<ScrapeMessage>,
  signal: AbortSignal,
) => {
  try {
    for await (const msg of messages) {
      if (signal.aborted) break;
      await out.write(`${JSON.stringify(msg)}\n`);
    }
  } catch (err) {
    if (!signal.aborted) await out.write(`${JSON.stringify({ error: String(err) })}\n`);
  }
};

export const volantiniRouter = (getDeps: () => VolantiniDeps = defaultVolantiniDeps) => {
  const router = new OpenAPIHono<UserContext>();
  // Ricerche in corso, per l'id che la pagina ha dato loro. Chi chiude la
  // pagina o preme Annulla ferma il generatore, così dc non viene letto per nulla.
  const running = new Map<string, AbortController>();

  // Scritture solo da questa app: un'altra pagina web potrebbe altrimenti
  // far partire da questo computer un giro di un'ora su dc.
  router.use('*', async (c, next) => {
    if (c.req.method !== 'GET' && c.req.header('sec-fetch-site') === 'cross-site') {
      return c.json(reply(403, 'Richiesta da un altro sito'), 403);
    }
    await next();
  });

  router.openapi(placesRoute, async (c) => {
    try {
      return c.json(await getDeps().searchPlaces(c.req.valid('query').q ?? ''), 200);
    } catch (err) {
      return c.json(reply(502, String(err)), 502);
    }
  });

  router.openapi(reverseRoute, async (c) => {
    const { lat: rawLat, lng: rawLng } = c.req.valid('query');
    const lat = rawLat === undefined || rawLat.trim() === '' ? Number.NaN : Number(rawLat);
    const lng = rawLng === undefined || rawLng.trim() === '' ? Number.NaN : Number(rawLng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return c.json(reply(400, 'lat e lng sono obbligatori'), 400);
    }
    try {
      const place = await getDeps().reversePlace(lat, lng);
      return place ? c.json(place, 200) : c.json(reply(404, 'Nessuna località trovata qui'), 404);
    } catch (err) {
      return c.json(reply(502, String(err)), 502);
    }
  });

  router.openapi(retailersRoute, async (c) => c.json(await getDeps().catalog.getCatalog(), 200));
  router.openapi(statusRoute, async (c) => c.json(await getDeps().catalog.getStatus(), 200));
  router.openapi(updateRoute, async (c) => c.json(await getDeps().catalog.update(), 200));

  // La ricerca: una riga NDJSON per volantino letto. Fuori da OpenAPI (è uno stream).
  router.post('/search', async (c) => {
    const { searchId, ...request } = await readSearchBody(await c.req.text());
    const search = getDeps().search;

    const stop = new AbortController();
    if (searchId) {
      running.get(searchId)?.abort();
      running.set(searchId, stop);
    }
    // Node segnala il client che se n'è andato (e lo stream onAbort lo conferma).
    c.req.raw.signal.addEventListener('abort', () => stop.abort());

    c.header('content-type', 'application/x-ndjson');
    c.header('cache-control', 'no-cache');
    c.header('x-accel-buffering', 'no');
    return stream(c, async (s) => {
      s.onAbort(() => stop.abort());
      try {
        await writeLines(s, search(request, stop.signal), stop.signal);
      } finally {
        if (searchId && running.get(searchId) === stop) running.delete(searchId);
      }
    });
  });

  // Ferma una ricerca in corso: la sua pagina non la vuole più. Il corpo arriva
  // come testo (sendBeacon manda text/plain, senza preflight CORS).
  router.post('/search/cancel', async (c) => {
    try {
      const body: unknown = JSON.parse(await c.req.text());
      const searchId =
        typeof body === 'object' && body !== null
          ? (body as { searchId?: unknown }).searchId
          : null;
      if (typeof searchId === 'string') running.get(searchId)?.abort();
    } catch {
      // corpo illeggibile: niente da annullare
    }
    return c.body(null, 204);
  });

  return router;
};
