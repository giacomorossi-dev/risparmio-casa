// L'API della Dispensa finta, nel browser: niente database. Voci e varianti stanno in
// memoria e il test legge cosa la pagina ha mandato (`patches`, `movements`, `created`,
// `photos`, `deleted`, `sectionWrites`, `groupWrites`). I prodotti di partenza dicono anche
// la loro voce (nome, sezione, modo, livello): una voce per sezione + nome, come la
// migrazione; `opts.groups` aggiunge soglie o voci senza varianti.
import { expect, type Page, type Route } from '@playwright/test';

export interface MockGroup {
  id: string;
  name: string;
  sectionId: string | null;
  tracking: 'pieces' | 'level';
  level: number | null;
  levelCheckedAt: string | null;
  lowBelow: number | null;
  fullFrom: number | null;
  countUnit: string | null;
  createdAt: string;
  updatedAt: string;
}

/** Una confezione: la singola, il pacco da 6. */
export interface MockPack {
  id: string;
  pieces: number;
  price: number | null;
  unitPrice: number | null;
}

/** Un prodotto di partenza: la variante e i campi della sua voce. */
export interface MockProduct {
  id: string;
  groupId: string;
  name: string;
  brand: string | null;
  variantName: string | null;
  packageQty: number | null;
  unit: string | null;
  packs: MockPack[];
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

/**
 * Un prodotto di partenza come lo scrivono i test: il prezzo di comodo diventa la sua
 * confezione singola, se non dice le sue confezioni.
 */
export type MockProductInput = Partial<Omit<MockProduct, 'packs'>> & {
  name: string;
  packs?: Partial<MockPack>[];
  packagePrice?: number | null;
};

let packSeq = 0;

/** Le confezioni come le dà l'API: l'id (nuovo se non c'è) e il prezzo per unità. */
const packsOf = (packs: Partial<MockPack>[], packageQty: number | null): MockPack[] =>
  packs.map((k) => {
    const price = k.price ?? null;
    const pieces = k.pieces ?? 1;
    return {
      id: k.id ?? `00000000-0000-4000-8000-0000000009${String(packSeq++).padStart(2, '0')}`,
      pieces,
      price,
      unitPrice: price !== null && packageQty ? price / (packageQty * pieces) : null,
    };
  });

const product = (
  { packagePrice = null, packs, ...over }: MockProductInput,
  i: number,
): MockProduct => {
  const packageQty = over.packageQty ?? null;
  return {
    id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
    groupId: '',
    brand: null,
    variantName: null,
    packageQty: null,
    unit: null,
    packs: packsOf(packs ?? [{ pieces: 1, price: packagePrice }], packageQty),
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
  };
};

export interface MockNamed {
  id: string;
  name: string;
}

/** Una categoria (nel codice «sezione»): icona, colore e posizione si possono omettere. */
export interface MockSection extends MockNamed {
  icon?: string;
  color?: string;
  position?: number;
}

export interface MockOptions {
  /** Quanto aspetta la risposta di un movimento (lo stato cambia subito). */
  slowMovesMs?: number;
  /** L'attesa di ogni lettura dell'elenco, nell'ordine: la prima è quella di apertura. */
  readDelays?: number[];
  /** L'elenco non si legge: 500. */
  failReads?: boolean;
  /** I movimenti (−1, +1, carichi) rispondono 400, come un carico rifiutato dall'API. */
  failMoves?: boolean;
  /** Quante modifiche (PATCH) falliscono, dalla prima. */
  failPatches?: number;
  /** Mettere o togliere una foto risponde 500. */
  failPhotos?: boolean;
  /** I file delle foto non si scaricano (404): la scheda deve mostrare il segnaposto. */
  brokenPhotoFiles?: boolean;
  /** Le categorie di partenza (in quest'ordine, se non dicono la posizione). */
  sections?: MockSection[];
  /** Il riordino delle categorie risponde 409, come se un'altra scheda le avesse cambiate. */
  failOrder?: boolean;
  /** Le insegne dei Volantini, per il negozio dei carichi (se no non le serve). */
  retailers?: { slug: string; name: string; kind?: 'store' | 'brand' }[];
  /** Soglie e altro per le voci (per nome), o voci senza varianti. */
  groups?: (Partial<MockGroup> & { name: string })[];
}

const groupKey = (sectionId: string | null, name: string) =>
  `${sectionId ?? ''}|${name.trim().toLowerCase()}`;

const groupId = (i: number) => `00000000-0000-4000-8000-0000000007${String(i).padStart(2, '0')}`;

const newGroup = (over: Partial<MockGroup> & { name: string }, i: number): MockGroup => ({
  id: groupId(i),
  sectionId: null,
  tracking: 'pieces',
  level: null,
  levelCheckedAt: null,
  lowBelow: null,
  fullFrom: null,
  countUnit: null,
  createdAt: STAMP,
  updatedAt: STAMP,
  ...over,
});

/** La voce di un prodotto di partenza: il suo nome, la sua sezione, il suo modo. */
const groupFields = (p: MockProductInput) => ({
  name: p.name,
  sectionId: p.sectionId ?? null,
  tracking: p.tracking ?? 'pieces',
  level: p.level ?? null,
  levelCheckedAt: p.levelCheckedAt ?? null,
});

/** Le voci dei prodotti di partenza (una per sezione + nome) più quelle di `extra`. */
function startGroups(
  products: MockProductInput[],
  extra: (Partial<MockGroup> & { name: string })[],
): MockGroup[] {
  const groups = new Map<string, MockGroup>();
  for (const p of products) {
    const key = groupKey(p.sectionId ?? null, p.name);
    const found = groups.get(key);
    if (!found) groups.set(key, newGroup(groupFields(p), groups.size));
    else if (p.tracking === 'level') Object.assign(found, { tracking: 'level', level: p.level });
  }
  for (const g of extra) {
    const key = groupKey(g.sectionId ?? null, g.name);
    const found = groups.get(key);
    if (found) Object.assign(found, g);
    else groups.set(key, newGroup(g, groups.size));
  }
  return [...groups.values()];
}

/** Un PNG 1×1: il file di ogni foto finta. */
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

export async function mockDispensaApi(
  page: Page,
  products: MockProductInput[] = [],
  links: { productKey: string; productId: string; packId?: string | null }[] = [],
  opts: MockOptions = {},
) {
  const groups = startGroups(products, opts.groups ?? []);
  /** La voce di un prodotto di partenza: quella della sua sezione col suo nome. */
  const groupOf = (p: MockProductInput) =>
    groups.find((g) => groupKey(g.sectionId, g.name) === groupKey(p.sectionId ?? null, p.name))
      ?.id ?? '';
  const state = {
    /** Le letture dell'elenco chieste e quelle già arrivate al browser. */
    reads: 0,
    served: 0,
    failedPatches: 0,
    groups,
    products: products.map((p, i) => product({ ...p, groupId: p.groupId ?? groupOf(p) }, i)),
    /** Le voci create, cambiate e cancellate, nell'ordine. */
    groupWrites: [] as { method: string; id?: string; body?: Record<string, unknown> }[],
    links: links.map((l) => ({ packId: null, ...l })),
    stockIns: [] as {
      id: string;
      items: { target: Record<string, string> }[];
      store?: { name: string; retailerSlug?: string };
    }[],
    created: [] as Record<string, unknown>[],
    patches: [] as { id: string; body: Record<string, unknown> }[],
    movements: [] as {
      id: string;
      body: {
        type: 'add' | 'remove';
        quantity: number;
        occurredAt?: string;
        store?: { name: string; retailerSlug?: string };
      };
    }[],
    sections: (opts.sections ?? []).map(
      (s, i): Required<MockSection> => ({ icon: 'package', color: 'grigio', position: i, ...s }),
    ),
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
  /** La variante come la dà l'API: nome, sezione e modo della sua voce, senza livello. */
  const served = (p: MockProduct) => {
    const g = state.groups.find((x) => x.id === p.groupId);
    const { level: _level, levelCheckedAt: _checked, ...rest } = p;
    return {
      ...rest,
      name: g?.name ?? p.name,
      sectionId: g?.sectionId ?? null,
      tracking: g?.tracking ?? 'pieces',
    };
  };
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'it');
  /** Una voce nuova, come la crea l'API. */
  const createGroup = (body: Body) => {
    const made = newGroup(
      {
        ...(body as Partial<MockGroup>),
        name: String(body.name),
        ...(body.level !== undefined && { levelCheckedAt: now() }),
      },
      state.groups.length + 50,
    );
    state.groups.push(made);
    return made;
  };
  /** Le richieste sull'elenco: leggere voci e collegamenti, creare, caricare la spesa. */
  const reads: Record<string, () => unknown> = {
    '/products': () => state.products.map(served),
    '/groups': () => [...state.groups].sort(byName),
    '/links': () => state.links,
    '/sections': () =>
      [...state.sections]
        .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name))
        .map((s) => ({ createdAt: STAMP, ...s })),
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
    '/groups': (body) => {
      state.groupWrites.push({ method: 'POST', body });
      return json(createGroup(body), 201);
    },
    '/sections': (body) => {
      state.sectionWrites.push({ method: 'POST', body });
      const made: Required<MockSection> = {
        id: `00000000-0000-4000-8000-0000000005${String(state.sections.length).padStart(2, '0')}`,
        name: String(body.name),
        icon: typeof body.icon === 'string' ? body.icon : 'package',
        color: typeof body.color === 'string' ? body.color : 'grigio',
        position: Math.max(-1, ...state.sections.map((x) => x.position)) + 1,
      };
      state.sections.push(made);
      return json({ ...made, createdAt: STAMP }, 201);
    },
    '/products': (body) => {
      state.created.push(body);
      if (!state.groups.some((g) => g.id === body.groupId)) return missing;
      const made = product(
        { ...(body as MockProductInput), name: '' },
        state.products.length + 100,
      );
      state.products.push(made);
      return json(served(made), 201);
    },
  };
  const onList = (method: string, path: string, body: Body) => {
    const read = method === 'GET' ? reads[path] : undefined;
    if (read) return json(read());
    const write = method === 'POST' ? writes[path] : undefined;
    return write ? write(body) : null;
  };
  /** Un movimento della marca (−1, +1, un carico); con `failMoves` lo rifiuta. */
  const move = (found: MockProduct, body: Body) => {
    if (opts.failMoves) return json({ message: 'Movimento non valido' }, 400);
    const input = body as { type: 'add' | 'remove'; quantity: number };
    state.movements.push({ id: found.id, body: input });
    found.currentStock += input.type === 'add' ? input.quantity : -input.quantity;
    return json({ id: 'm', productId: found.id, ...input }, 201);
  };
  /** Le richieste su una voce: cambiarla, un movimento, cancellarla. */
  const onProduct = (method: string, found: MockProduct, sub: string | undefined, body: Body) => {
    if (method === 'PATCH' && !sub) {
      state.patches.push({ id: found.id, body });
      const { packs, ...rest } = body as Partial<MockProduct>;
      Object.assign(found, rest);
      found.packs = packsOf(packs ?? found.packs, found.packageQty);
      return json(served(found));
    }
    if (method === 'POST' && sub === 'movements') return move(found, body);
    if (method === 'DELETE' && !sub) {
      state.deleted.push(found.id);
      state.products = state.products.filter((p) => p !== found);
      return { status: 204 };
    }
    return null;
  };
  /** Il riordino: tutte le categorie, nel nuovo ordine (un elenco diverso: 409). */
  const reorder = (body: Body) => {
    state.sectionWrites.push({ method: 'PUT', id: 'order', body });
    const ids = body.ids as string[];
    const same =
      ids.length === state.sections.length && state.sections.every((s) => ids.includes(s.id));
    if (opts.failOrder || !same) return json({ message: 'Le categorie sono cambiate' }, 409);
    for (const s of state.sections) s.position = ids.indexOf(s.id);
    return json(reads['/sections']?.());
  };
  const patchSection = (found: Required<MockSection>, body: Body) => {
    state.sectionWrites.push({ method: 'PATCH', id: found.id, body });
    for (const key of ['name', 'icon', 'color'] as const)
      if (typeof body[key] === 'string') found[key] = body[key];
    return json({ ...found, createdAt: STAMP });
  };
  const dropSection = (found: Required<MockSection>) => {
    state.sectionWrites.push({ method: 'DELETE', id: found.id });
    state.sections = state.sections.filter((s) => s !== found);
    for (const g of state.groups) if (g.sectionId === found.id) g.sectionId = null;
    return { status: 204 };
  };
  /** Una categoria: riordinare, cambiarla o cancellarla (i suoi prodotti restano, senza). */
  const onSection = (method: string, id: string | undefined, body: Body) => {
    if (method === 'PUT' && id === 'order') return reorder(body);
    const found = state.sections.find((s) => s.id === id);
    if (!found) return null;
    if (method === 'PATCH') return patchSection(found, body);
    return method === 'DELETE' ? dropSection(found) : null;
  };
  /** Una voce: cambiarla (il livello segna la data) o cancellarla con le sue varianti. */
  const onGroup = (method: string, id: string | undefined, body: Body) => {
    const found = state.groups.find((g) => g.id === id);
    if (!found) return null;
    if (method === 'PATCH') {
      state.groupWrites.push({ method, id: found.id, body });
      Object.assign(found, body, body.level !== undefined && { levelCheckedAt: now() });
      return json(found);
    }
    if (method === 'DELETE') {
      state.groupWrites.push({ method, id: found.id });
      state.groups = state.groups.filter((g) => g !== found);
      state.products = state.products.filter((p) => p.groupId !== found.id);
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
    if (collection === 'groups') return onGroup(method, id, body);
    const found = collection === 'products' && state.products.find((p) => p.id === id);
    return (found && onProduct(method, found, sub, body)) || null;
  };
  const missing = json({ message: 'non c’è' }, 404);
  const wait = (ms: number | undefined) =>
    ms ? new Promise((resolve) => setTimeout(resolve, ms)) : undefined;
  /** L'elenco com'è adesso, consegnato dopo l'attesa scelta per quella lettura. */
  const readProducts = async (route: Route) => {
    if (opts.failReads) return route.fulfill(json({ message: 'La dispensa non risponde.' }, 500));
    const snapshot = json(state.products.map(served));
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

  // Solo se il test le dice: negli e2e dei Volantini le insegne le serve il loro mock.
  const { retailers } = opts;
  if (retailers)
    await page.route('**/api/volantini/retailers', (route) =>
      route.fulfill({
        json: retailers.map((r) => ({
          imageUrl: '',
          category: 'iper-e-supermercati',
          kind: 'store',
          ...r,
        })),
      }),
    );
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

/**
 * Apre il prodotto (la freccia «Mostra marche e prezzi di X»), se non è già aperto: le marche,
 * con foto, −1/+1, ⋯ e confezioni, ci sono solo così.
 */
export async function openGroup(page: Page, groupName: string): Promise<void> {
  const toggle = page.getByRole('button', {
    name: `Mostra marche e prezzi di ${groupName}`,
    exact: true,
  });
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
}
