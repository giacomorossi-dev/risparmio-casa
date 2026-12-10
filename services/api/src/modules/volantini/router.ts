import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import type { Database } from '@rc/db';
import {
  type DoveConvieneData,
  type Flyer,
  type Place,
  type Preset,
  type ProductQuery,
  placeLabel,
  readDoveConvieneExport,
  type ScrapeMessage,
  type ShoppingItem,
} from '@rc/dc/model';
import { HTTPException } from 'hono/http-exception';
import { stream } from 'hono/streaming';

import { getDb } from '../../lib/request.ts';
import type { UserContext } from '../../lib/user.ts';
import { defaultVolantiniDeps, type VolantiniDeps } from './deps.ts';
import {
  VolantiniCatalogStatusSchema,
  VolantiniErrorSchema,
  VolantiniImportBodySchema,
  VolantiniImportSummarySchema,
  VolantiniPlaceSchema,
  VolantiniPlaceSuggestionSchema,
  VolantiniPlacesQuerySchema,
  VolantiniPresetsBodySchema,
  VolantiniRetailerSchema,
  VolantiniReverseQuerySchema,
  VolantiniSearchBodySchema,
  VolantiniSettingsSchema,
  VolantiniShoppingListBodySchema,
  VolantiniStateSchema,
} from './schemas.ts';
import {
  importData,
  isEmpty,
  loadState,
  NotEmptyError,
  savePresets,
  saveSettings,
  saveShoppingList,
} from './user-data.ts';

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

const body = <T extends z.ZodTypeAny>(schema: T) => ({
  content: { 'application/json': { schema } },
  required: true,
});

const stateRoute = createRoute({
  method: 'get',
  path: '/state',
  responses: { 200: json(VolantiniStateSchema, 'Preset, località e lista della spesa') },
});

const presetsRoute = createRoute({
  method: 'put',
  path: '/presets',
  request: { body: body(VolantiniPresetsBodySchema) },
  responses: {
    204: { description: 'Preset salvati (sostituiscono i precedenti)' },
    400: errorResponse('Corpo non valido'),
  },
});

const settingsRoute = createRoute({
  method: 'put',
  path: '/settings',
  request: { body: body(VolantiniSettingsSchema) },
  responses: {
    204: { description: 'Preset attivo e località salvati' },
    400: errorResponse('Corpo non valido'),
  },
});

const shoppingListRoute = createRoute({
  method: 'put',
  path: '/shopping-list',
  request: { body: body(VolantiniShoppingListBodySchema) },
  responses: {
    204: { description: 'Lista della spesa salvata (sostituisce la precedente)' },
    400: errorResponse('Corpo non valido'),
  },
});

const previewRoute = createRoute({
  method: 'post',
  path: '/import/preview',
  request: { body: body(VolantiniImportBodySchema) },
  responses: {
    200: json(VolantiniImportSummarySchema, 'Cosa si importerebbe, senza salvare nulla'),
    400: errorResponse('Dati non riconosciuti'),
  },
});

const importRoute = createRoute({
  method: 'post',
  path: '/import',
  request: { body: body(VolantiniImportBodySchema) },
  responses: {
    201: json(VolantiniImportSummarySchema, 'Dati importati'),
    400: errorResponse('Dati non riconosciuti'),
    409: errorResponse('Non si può importare'),
  },
});

const NOT_EMPTY_REASON = 'Volantini ha già dei dati: si importa solo in un Volantini vuoto.';
const NEEDS_CATALOG_REASON =
  "Carica prima l'elenco insegne (bun run volantini:insegne): i preset vecchi nominano le insegne per nome.";

const reply = (status: number, message: string) => ({ code: status, message });

/** Il testo incollato (il JSON delle chiavi `dove-conviene:*`) letto come dove-conviene. */
const readImportText = (
  text: string,
  catalog: Parameters<typeof readDoveConvieneExport>[1],
): DoveConvieneData => {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    raw = null;
  }
  const data =
    typeof raw === 'object' && raw !== null && !Array.isArray(raw)
      ? readDoveConvieneExport(raw as Record<string, unknown>, catalog)
      : null;
  if (!data?.hasData) {
    throw new HTTPException(400, {
      message: 'Non riconosco questi dati: incolla quello che ha copiato il comando',
    });
  }
  return data;
};

const summarize = (data: DoveConvieneData, empty: boolean) => ({
  presets: data.presets.map((p) => ({
    name: p.name,
    retailers: p.retailers.length,
    products: p.products.length,
  })),
  activePreset: data.presets.find((p) => p.id === data.activePresetId)?.name ?? null,
  shoppingItems: data.shoppingList.length,
  place: data.place ? placeLabel(data.place) : null,
  unresolved: data.unresolved,
  canImport: empty && !data.needsCatalog,
  reason: !empty ? NOT_EMPTY_REASON : data.needsCatalog ? NEEDS_CATALOG_REASON : null,
});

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
    if (!signal.aborted) {
      console.error('volantini: ricerca fallita', err);
      await out.write(`${JSON.stringify({ error: String(err) })}\n`);
    }
  }
};

export const volantiniRouter = (
  getDeps: () => VolantiniDeps = defaultVolantiniDeps,
  getDatabase: () => Database = getDb,
) => {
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
      console.error('volantini: ricerca località fallita', err);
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
      console.error('volantini: località inversa fallita', err);
      return c.json(reply(502, String(err)), 502);
    }
  });

  router.openapi(retailersRoute, async (c) => c.json(await getDeps().catalog.getCatalog(), 200));
  router.openapi(statusRoute, async (c) => c.json(await getDeps().catalog.getStatus(), 200));
  router.openapi(updateRoute, async (c) => c.json(await getDeps().catalog.update(), 200));

  // Dati dell'utente: si salvano per intero, come li scriveva il localStorage.
  router.openapi(stateRoute, async (c) =>
    c.json(await loadState(getDatabase(), c.get('userId')), 200),
  );
  router.openapi(presetsRoute, async (c) => {
    const { presets } = c.req.valid('json');
    await savePresets(getDatabase(), c.get('userId'), presets as Preset[]);
    return c.body(null, 204);
  });
  router.openapi(settingsRoute, async (c) => {
    await saveSettings(getDatabase(), c.get('userId'), c.req.valid('json'));
    return c.body(null, 204);
  });
  router.openapi(shoppingListRoute, async (c) => {
    const { items } = c.req.valid('json');
    await saveShoppingList(getDatabase(), c.get('userId'), items as ShoppingItem[]);
    return c.body(null, 204);
  });

  // Importazione una tantum dei dati di dove-conviene, solo in un Volantini vuoto.
  router.openapi(previewRoute, async (c) => {
    const data = readImportText(c.req.valid('json').text, await getDeps().catalog.getCatalog());
    return c.json(summarize(data, await isEmpty(getDatabase(), c.get('userId'))), 200);
  });
  router.openapi(importRoute, async (c) => {
    const userId = c.get('userId');
    const data = readImportText(c.req.valid('json').text, await getDeps().catalog.getCatalog());
    const summary = summarize(data, await isEmpty(getDatabase(), userId));
    if (!summary.canImport) {
      return c.json(reply(409, summary.reason ?? NOT_EMPTY_REASON), 409);
    }
    try {
      await importData(getDatabase(), userId, data);
    } catch (err) {
      if (err instanceof NotEmptyError) return c.json(reply(409, NOT_EMPTY_REASON), 409);
      throw err;
    }
    return c.json(summary, 201);
  });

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
