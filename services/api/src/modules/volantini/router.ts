import { createRoute, OpenAPIHono, z } from '@hono/zod-openapi';
import type { Database } from '@rc/db';
import {
  type DoveConvieneData,
  type Flyer,
  type NewPurchase,
  type Place,
  type Preset,
  type ProductQuery,
  placeKey,
  placeLabel,
  readDoveConvieneExport,
  type ShoppingItem,
} from '@rc/dc/model';
import { HTTPException } from 'hono/http-exception';

import { getDb } from '../../lib/request.ts';
import type { UserContext } from '../../lib/user.ts';
import { scanAndQueue } from './auto-scan.ts';
import { defaultVolantiniDeps, type VolantiniDeps } from './deps.ts';
import { closeShopping, deletePurchase, listPurchases, updatePurchase } from './purchases-store.ts';
import {
  VolantiniAutoScanSchema,
  VolantiniCancelBodySchema,
  VolantiniCatalogStatusSchema,
  VolantiniCloseBodySchema,
  VolantiniDownloadBodySchema,
  VolantiniErrorSchema,
  VolantiniGroceriesSchema,
  VolantiniImportBodySchema,
  VolantiniImportSummarySchema,
  VolantiniLevelBodySchema,
  VolantiniPlaceFlyersSchema,
  VolantiniPlaceRetailersSchema,
  VolantiniPlaceSchema,
  VolantiniPlaceSuggestionSchema,
  VolantiniPlacesQuerySchema,
  VolantiniPresetsBodySchema,
  VolantiniProductCategoriesSchema,
  VolantiniPurchaseIdSchema,
  VolantiniPurchasePatchSchema,
  VolantiniPurchaseSchema,
  VolantiniPurchasesSchema,
  VolantiniReadAllBodySchema,
  VolantiniRetailerSchema,
  VolantiniReverseQuerySchema,
  VolantiniScanResultSchema,
  VolantiniSearchBodySchema,
  VolantiniSearchResultSchema,
  VolantiniSettingsSchema,
  VolantiniShoppingListBodySchema,
  VolantiniStateSchema,
} from './schemas.ts';
import {
  importData,
  isEmpty,
  loadState,
  NotEmptyError,
  saveCategories,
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

const categoriesRoute = createRoute({
  method: 'put',
  path: '/categories',
  request: { body: body(VolantiniProductCategoriesSchema) },
  responses: {
    204: { description: 'Categorie dei prodotti salvate (sostituiscono le precedenti)' },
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

const purchasesRoute = createRoute({
  method: 'get',
  path: '/purchases',
  responses: { 200: json(VolantiniPurchasesSchema, 'Gli acquisti, dal giorno più recente') },
});

const closeRoute = createRoute({
  method: 'post',
  path: '/purchases/close',
  request: { body: body(VolantiniCloseBodySchema) },
  responses: {
    204: { description: 'Acquisti salvati e lista della spesa sostituita, insieme' },
    400: errorResponse('Corpo non valido'),
    403: errorResponse('Richiesta da un altro sito'),
  },
});

const purchasePatchRoute = createRoute({
  method: 'patch',
  path: '/purchases/{id}',
  request: { params: VolantiniPurchaseIdSchema, body: body(VolantiniPurchasePatchSchema) },
  responses: {
    200: json(VolantiniPurchaseSchema, "L'acquisto corretto"),
    400: errorResponse('Corpo non valido'),
    403: errorResponse('Richiesta da un altro sito'),
    404: errorResponse('Acquisto non trovato'),
  },
});

const purchaseDeleteRoute = createRoute({
  method: 'delete',
  path: '/purchases/{id}',
  request: { params: VolantiniPurchaseIdSchema },
  responses: {
    204: { description: 'Acquisto cancellato' },
    403: errorResponse('Richiesta da un altro sito'),
    404: errorResponse('Acquisto non trovato'),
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

const scanRoute = createRoute({
  method: 'post',
  path: '/scan',
  request: { body: body(VolantiniPlaceRetailersSchema) },
  responses: {
    200: json(
      VolantiniScanResultSchema,
      'I volantini trovati vicino alla località, salvati, con lo stato della coda',
    ),
    400: errorResponse('Corpo non valido'),
  },
});

const autoScanRoute = createRoute({
  method: 'get',
  path: '/auto-scan',
  responses: { 200: json(VolantiniAutoScanSchema, 'Lo stato della ricerca automatica') },
});

const flyersRoute = createRoute({
  method: 'post',
  path: '/flyers',
  request: { body: body(VolantiniPlaceRetailersSchema) },
  responses: {
    200: json(VolantiniPlaceFlyersSchema, 'I volantini salvati della località'),
    400: errorResponse('Corpo non valido'),
  },
});

const downloadRoute = createRoute({
  method: 'post',
  path: '/flyers/download',
  request: { body: body(VolantiniDownloadBodySchema) },
  responses: {
    204: { description: 'Volantini messi in coda' },
    400: errorResponse('Corpo non valido'),
  },
});

const cancelRoute = createRoute({
  method: 'post',
  path: '/flyers/cancel',
  request: { body: body(VolantiniCancelBodySchema) },
  responses: {
    204: { description: 'Volantino annullato' },
    400: errorResponse('Corpo non valido'),
  },
});

const readAllRoute = createRoute({
  method: 'post',
  path: '/flyers/read-all',
  request: { body: body(VolantiniReadAllBodySchema) },
  responses: {
    204: {
      description: 'Volantino saltato o letto senza prodotti rimesso in coda, da leggere tutto',
    },
    400: errorResponse('Corpo non valido'),
  },
});

const resumeRoute = createRoute({
  method: 'post',
  path: '/queue/resume',
  responses: { 204: { description: 'Coda ripresa' } },
});

const getLevelRoute = createRoute({
  method: 'get',
  path: '/queue/level',
  responses: { 200: json(VolantiniLevelBodySchema, 'Il livello di risorse della coda') },
});

const levelRoute = createRoute({
  method: 'put',
  path: '/queue/level',
  request: { body: body(VolantiniLevelBodySchema) },
  responses: {
    204: { description: 'Livello di risorse salvato' },
    400: errorResponse('Corpo non valido'),
  },
});

const groceriesRoute = createRoute({
  method: 'get',
  path: '/queue/groceries',
  responses: {
    200: json(VolantiniGroceriesSchema, 'La spunta "Leggi solo i volantini della spesa"'),
  },
});

const setGroceriesRoute = createRoute({
  method: 'put',
  path: '/queue/groceries',
  request: { body: body(VolantiniGroceriesSchema) },
  responses: {
    204: { description: 'Spunta salvata' },
    400: errorResponse('Corpo non valido'),
  },
});

const searchRoute = createRoute({
  method: 'post',
  path: '/search',
  request: { body: body(VolantiniSearchBodySchema) },
  responses: {
    200: json(
      VolantiniSearchResultSchema,
      'I prodotti trovati nei volantini già scaricati, e quanti volantini mancano',
    ),
    400: errorResponse('Corpo non valido'),
  },
});

export const volantiniRouter = (
  getDeps: () => VolantiniDeps = defaultVolantiniDeps,
  getDatabase: () => Database = getDb,
) => {
  const router = new OpenAPIHono<UserContext>();
  // Scritture solo da questa app: un'altra pagina web potrebbe altrimenti
  // far partire da questo computer letture di dc o dell'AI.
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
    const { added, removed } = await savePresets(
      getDatabase(),
      c.get('userId'),
      presets as Preset[],
    );
    // Un'insegna che nessun preset usa più esce dalla coda; quelle nuove si
    // cercano subito, senza far aspettare il salvataggio.
    if (removed.length > 0) await getDeps().queue.dequeueRetailers(removed);
    if (added.length > 0) void getDeps().autoScan.retailersAdded(added);
    return c.body(null, 204);
  });
  router.openapi(settingsRoute, async (c) => {
    await saveSettings(getDatabase(), c.get('userId'), c.req.valid('json'));
    return c.body(null, 204);
  });
  router.openapi(categoriesRoute, async (c) => {
    await saveCategories(getDatabase(), c.get('userId'), c.req.valid('json'));
    return c.body(null, 204);
  });
  router.openapi(shoppingListRoute, async (c) => {
    const { items } = c.req.valid('json');
    await saveShoppingList(getDatabase(), c.get('userId'), items as ShoppingItem[]);
    return c.body(null, 204);
  });

  // Acquisti: si scrivono chiudendo una lista, si correggono e si cancellano uno per uno.
  router.openapi(purchasesRoute, async (c) =>
    c.json({ purchases: await listPurchases(getDatabase(), c.get('userId')) }, 200),
  );
  router.openapi(closeRoute, async (c) => {
    const { purchases, shoppingList } = c.req.valid('json');
    await closeShopping(
      getDatabase(),
      c.get('userId'),
      purchases as NewPurchase[],
      shoppingList as ShoppingItem[],
    );
    return c.body(null, 204);
  });
  router.openapi(purchasePatchRoute, async (c) => {
    const { id } = c.req.valid('param');
    const { day, paidPrice, quantity } = c.req.valid('json');
    const patch = {
      ...(day !== undefined && { day }),
      ...(paidPrice !== undefined && { paidPrice }),
      ...(quantity !== undefined && { quantity }),
    };
    const fixed = await updatePurchase(getDatabase(), c.get('userId'), id, patch);
    return fixed ? c.json(fixed, 200) : c.json(reply(404, 'Acquisto non trovato'), 404);
  });
  router.openapi(purchaseDeleteRoute, async (c) => {
    const { id } = c.req.valid('param');
    return (await deletePurchase(getDatabase(), c.get('userId'), id))
      ? c.body(null, 204)
      : c.json(reply(404, 'Acquisto non trovato'), 404);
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

  // Volantini: la scansione legge dc, il resto lavora sul DB e sulla coda.
  router.openapi(scanRoute, async (c) => {
    const { place, retailers } = c.req.valid('json');
    const chosen = retailers as unknown as Flyer[];
    const deps = getDeps();
    // Salva i volantini trovati e mette in coda quelli da leggere; scannedAt è
    // l'ora di questa scansione anche se non ha trovato volantini delle insegne scelte.
    const { scannedAt, errors } = await scanAndQueue(
      deps,
      place as unknown as Place,
      chosen,
      c.get('userId'),
    );
    const { flyers } = await deps.flyers.listForPlace(placeKey(place), chosen);
    return c.json(
      {
        scannedAt,
        flyers,
        queue: deps.queue.state(),
        level: await deps.queue.level(),
        searching: deps.autoScan.searching(),
        activity: await deps.queue.activity(),
        errors,
      },
      200,
    );
  });
  router.openapi(autoScanRoute, async (c) => {
    const { enabled, ranAt, queued, errors, added } = await getDeps().autoScan.status();
    return c.json({ enabled, ranAt, queued, errors, added }, 200);
  });
  router.openapi(flyersRoute, async (c) => {
    const { place, retailers } = c.req.valid('json');
    const deps = getDeps();
    const { scannedAt, flyers } = await deps.flyers.listForPlace(
      placeKey(place),
      retailers as unknown as Flyer[],
    );
    return c.json(
      {
        scannedAt,
        flyers,
        queue: deps.queue.state(),
        level: await deps.queue.level(),
        searching: deps.autoScan.searching(),
        activity: await deps.queue.activity(),
      },
      200,
    );
  });
  router.openapi(downloadRoute, async (c) => {
    await getDeps().queue.enqueue(c.req.valid('json').ids);
    return c.body(null, 204);
  });
  router.openapi(cancelRoute, async (c) => {
    await getDeps().queue.cancel(c.req.valid('json').id);
    return c.body(null, 204);
  });
  router.openapi(readAllRoute, async (c) => {
    await getDeps().queue.readAll(c.req.valid('json').id);
    return c.body(null, 204);
  });
  router.openapi(resumeRoute, (c) => {
    getDeps().queue.resume();
    return c.body(null, 204);
  });
  router.openapi(getLevelRoute, async (c) => c.json({ level: await getDeps().queue.level() }, 200));
  router.openapi(levelRoute, async (c) => {
    await getDeps().queue.setLevel(c.req.valid('json').level);
    return c.body(null, 204);
  });
  router.openapi(groceriesRoute, async (c) =>
    c.json({ onlyGroceries: await getDeps().queue.onlyGroceries() }, 200),
  );
  router.openapi(setGroceriesRoute, async (c) => {
    await getDeps().queue.setOnlyGroceries(c.req.valid('json').onlyGroceries);
    return c.body(null, 204);
  });
  router.openapi(searchRoute, async (c) => {
    const { place, retailers, products } = c.req.valid('json');
    return c.json(
      await getDeps().flyers.search(
        placeKey(place),
        retailers as unknown as Flyer[],
        products as ProductQuery[],
      ),
      200,
    );
  });

  return router;
};
