// L'API della Dispensa finta, nel browser: niente database. Le voci stanno in memoria
// e il test legge cosa la pagina ha mandato (`patches`, `movements`, `created`, `photos`,
// `deleted`, `sectionWrites`).
import type { Page, Route } from '@playwright/test';

export interface MockProduct {
  id: string;
  name: string;
  brand: string | null;
  packageQty: number | null;
  unit: string | null;
  packagePrice: number | null;
  unitPrice: number | null;
  storeId: string | null;
  choice: 'quality' | 'saving' | null;
  note: string | null;
  sectionId: string | null;
  imageUrl: string | null;
  currentStock: number;
  tracking: 'pieces' | 'level';
  level: number | null;
  levelCheckedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

const STAMP = '2026-12-01T10:00:00.000Z';

export const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();

/** Il prezzo unitario come lo calcola l'API: prezzo / quantità, se ci sono tutti e due. */
const priced = (p: MockProduct): MockProduct => {
  p.unitPrice =
    p.packagePrice !== null && p.packageQty !== null && p.packageQty > 0
      ? p.packagePrice / p.packageQty
      : null;
  return p;
};

const product = (over: Partial<MockProduct> & { name: string }, i: number): MockProduct =>
  priced({
    id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
    brand: null,
    packageQty: null,
    unit: null,
    packagePrice: null,
    unitPrice: null,
    storeId: null,
    choice: null,
    note: null,
    sectionId: null,
    imageUrl: null,
    currentStock: 0,
    tracking: 'pieces',
    level: null,
    levelCheckedAt: null,
    createdAt: STAMP,
    updatedAt: STAMP,
    ...over,
  });

export interface MockNamed {
  id: string;
  name: string;
}

export interface MockOptions {
  /** Quanto aspetta la risposta di un movimento (lo stato cambia subito). */
  slowMovesMs?: number;
  /** L'attesa di ogni lettura dell'elenco, nell'ordine: la prima è quella di apertura. */
  readDelays?: number[];
  /** L'elenco non si legge: 500. */
  failReads?: boolean;
  /** Quante modifiche (PATCH) falliscono, dalla prima. */
  failPatches?: number;
  /** Mettere o togliere una foto risponde 500. */
  failPhotos?: boolean;
  /** I file delle foto non si scaricano (404): la scheda deve mostrare il segnaposto. */
  brokenPhotoFiles?: boolean;
  /** Le sezioni e i negozi di partenza. */
  sections?: MockNamed[];
  stores?: MockNamed[];
}

/** Un PNG 1×1: il file di ogni foto finta. */
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

export async function mockDispensaApi(
  page: Page,
  products: (Partial<MockProduct> & { name: string })[] = [],
  links: { productKey: string; productId: string }[] = [],
  opts: MockOptions = {},
) {
  const state = {
    /** Le letture dell'elenco chieste e quelle già arrivate al browser. */
    reads: 0,
    served: 0,
    failedPatches: 0,
    products: products.map(product),
    links,
    stockIns: [] as { id: string; items: { target: Record<string, string> }[] }[],
    created: [] as Record<string, unknown>[],
    patches: [] as { id: string; body: Record<string, unknown> }[],
    movements: [] as { id: string; body: { type: 'add' | 'remove'; quantity: number } }[],
    sections: [...(opts.sections ?? [])],
    stores: [...(opts.stores ?? [])],
    /** Le sezioni create, rinominate e cancellate, nell'ordine. */
    sectionWrites: [] as { method: string; id?: string; body?: Record<string, unknown> }[],
    /** Gli id dei prodotti cancellati. */
    deleted: [] as string[],
    /** Le foto messe (PUT, col tipo e i byte) e tolte (DELETE), nell'ordine. */
    photos: [] as { id: string; method: 'PUT' | 'DELETE'; type?: string; size?: number }[],
    photoVersion: 0,
  };
  const json = (body: unknown, status = 200) => ({
    status,
    contentType: 'application/json',
    body: JSON.stringify(body),
  });
  type Body = Record<string, unknown>;
  const now = () => new Date().toISOString();
  /** Le richieste sull'elenco: leggere voci e collegamenti, creare, caricare la spesa. */
  const reads: Record<string, () => unknown> = {
    '/products': () => state.products,
    '/links': () => state.links,
    '/stores': () => state.stores.map((s) => ({ address: null, createdAt: STAMP, ...s })),
    '/sections': () => state.sections.map((s) => ({ createdAt: STAMP, ...s })),
  };
  const writes: Record<string, (body: Body) => ReturnType<typeof json>> = {
    '/stock-in': (body) => {
      const stockIn = body as (typeof state.stockIns)[number];
      // Una voce scelta che non c'è (più): 404 e niente carico, come l'API vera.
      const missing = stockIn.items.some(
        (i) => 'productId' in i.target && !state.products.some((p) => p.id === i.target.productId),
      );
      if (missing) return json({ message: 'Voce della dispensa non trovata' }, 404);
      state.stockIns.push(stockIn);
      const targets = new Set(stockIn.items.map((i) => JSON.stringify(i.target)));
      return json({ updated: targets.size });
    },
    '/sections': (body) => {
      state.sectionWrites.push({ method: 'POST', body });
      const made = {
        id: `00000000-0000-4000-8000-0000000005${String(state.sections.length).padStart(2, '0')}`,
        name: String(body.name),
      };
      state.sections.push(made);
      return json({ ...made, createdAt: STAMP }, 201);
    },
    '/products': (body) => {
      state.created.push(body);
      const fields = body as Partial<MockProduct> & { name: string };
      const made = product(
        { ...fields, ...(body.level !== undefined && { levelCheckedAt: now() }) },
        state.products.length + 100,
      );
      state.products.push(made);
      return json(made, 201);
    },
  };
  const onList = (method: string, path: string, body: Body) => {
    const read = method === 'GET' ? reads[path] : undefined;
    if (read) return json(read());
    const write = method === 'POST' ? writes[path] : undefined;
    return write ? write(body) : null;
  };
  /** Le richieste su una voce: cambiarla, un movimento, cancellarla. */
  const onProduct = (method: string, found: MockProduct, sub: string | undefined, body: Body) => {
    if (method === 'PATCH' && !sub) {
      state.patches.push({ id: found.id, body });
      Object.assign(found, body, body.level !== undefined && { levelCheckedAt: now() });
      return json(priced(found));
    }
    if (method === 'POST' && sub === 'movements') {
      const move = body as { type: 'add' | 'remove'; quantity: number };
      state.movements.push({ id: found.id, body: move });
      found.currentStock += move.type === 'add' ? move.quantity : -move.quantity;
      return json({ id: 'm', productId: found.id, ...move }, 201);
    }
    if (method === 'DELETE' && !sub) {
      state.deleted.push(found.id);
      state.products = state.products.filter((p) => p !== found);
      return { status: 204 };
    }
    return null;
  };
  /** Una sezione: rinominarla o cancellarla (i suoi prodotti restano, senza sezione). */
  const onSection = (method: string, id: string | undefined, body: Body) => {
    const found = state.sections.find((s) => s.id === id);
    if (!found) return null;
    if (method === 'PATCH') {
      state.sectionWrites.push({ method, id: found.id, body });
      found.name = String(body.name);
      return json({ ...found, createdAt: STAMP });
    }
    if (method === 'DELETE') {
      state.sectionWrites.push({ method, id: found.id });
      state.sections = state.sections.filter((s) => s !== found);
      for (const p of state.products) if (p.sectionId === found.id) p.sectionId = null;
      return { status: 204 };
    }
    return null;
  };
  /** Le richieste su una voce o su una sezione. */
  const onItem = (
    method: string,
    collection: string | undefined,
    id: string | undefined,
    sub: string | undefined,
    body: Body,
  ) => {
    if (collection === 'sections') return onSection(method, id, body);
    const found = collection === 'products' && state.products.find((p) => p.id === id);
    return (found && onProduct(method, found, sub, body)) || null;
  };
  const missing = json({ message: 'non c’è' }, 404);
  const wait = (ms: number | undefined) =>
    ms ? new Promise((resolve) => setTimeout(resolve, ms)) : undefined;
  /** L'elenco com'è adesso, consegnato dopo l'attesa scelta per quella lettura. */
  const readProducts = async (route: Route) => {
    if (opts.failReads) return route.fulfill(json({ message: 'La dispensa non risponde.' }, 500));
    const snapshot = json(state.products);
    await wait(opts.readDelays?.[state.reads++]);
    await route.fulfill(snapshot);
    state.served++;
  };
  /** Il file della foto di una voce. */
  const photoFile = (found: MockProduct) =>
    opts.brokenPhotoFiles || !found.imageUrl
      ? missing
      : { status: 200, contentType: 'image/png', body: PNG_1X1 };
  /** La foto di una voce: metterla, toglierla, scaricarne il file. */
  const onPhoto = (route: Route, found: MockProduct | undefined) => {
    const request = route.request();
    const method = request.method();
    if (!found) return route.fulfill(missing);
    if (method === 'GET') return route.fulfill(photoFile(found));
    if (opts.failPhotos) return route.fulfill(json({ message: 'Foto non salvata.' }, 500));
    if (method === 'PUT') {
      state.photos.push({
        id: found.id,
        method,
        type: request.headers()['content-type'] ?? '',
        size: request.postDataBuffer()?.length ?? 0,
      });
      found.imageUrl = `/api/dispensa/products/${found.id}/image?v=${++state.photoVersion}`;
      return route.fulfill({ status: 204 });
    }
    if (method === 'DELETE') {
      state.photos.push({ id: found.id, method });
      found.imageUrl = null;
      return route.fulfill({ status: 204 });
    }
    return route.fulfill(missing);
  };
  /** Il corpo, solo se è JSON: una foto arriva coi suoi byte. */
  const jsonBody = (request: ReturnType<Route['request']>): Body => {
    const isJson = (request.headers()['content-type'] ?? '').includes('application/json');
    return (isJson && request.postData() ? request.postDataJSON() : {}) as Body;
  };
  const failing = (method: string) =>
    method === 'PATCH' && state.failedPatches < (opts.failPatches ?? 0);

  await page.route('**/api/dispensa/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname.replace(/^.*\/api\/dispensa/, '');
    const method = request.method();
    const [, collection, id, sub] = path.split('/');
    if (collection === 'products' && sub === 'image') {
      return onPhoto(
        route,
        state.products.find((p) => p.id === id),
      );
    }
    const body = jsonBody(request);
    if (method === 'GET' && path === '/products') return readProducts(route);
    if (failing(method)) {
      state.failedPatches++;
      return route.fulfill(json({ message: 'Modifica non salvata.' }, 500));
    }
    const listed = onList(method, path, body);
    if (listed) return route.fulfill(listed);
    const response = onItem(method, collection, id, sub, body) ?? missing;
    if (sub === 'movements') await wait(opts.slowMovesMs);
    return route.fulfill(response);
  });
  return state;
}
