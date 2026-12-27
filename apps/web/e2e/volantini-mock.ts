import type { BrowserContext, Page } from '@playwright/test';
import type { Schemas } from '@rc/api-client';
import type {
  CatalogStatus,
  PlaceFlyers,
  Purchase,
  QueueActivity,
  Retailer,
  SavedFlyer,
  ScanResult,
  SearchResult,
} from '@rc/dc/model';

// L'API di Volantini simulata nel browser: gli e2e non hanno bisogno di API,
// database né dc. Ogni richiesta a **/api/volantini/** riceve dati fissi.

type VolantiniState = Schemas['VolantiniState'];
type ImportSummary = Schemas['VolantiniImportSummary'];

/** A saved flyer with the fields a test doesn't care about filled in. */
export const savedFlyer = (
  over: Partial<SavedFlyer> & Pick<SavedFlyer, 'id' | 'retailerName'>,
): SavedFlyer => ({
  url: `https://www.doveconviene.it/volantino/${over.id}`,
  retailerSlug: over.id,
  title: null,
  imageUrl: `https://img.test/${over.id}-cover.png`,
  validity: null,
  expiresOn: null,
  distance: '1,2 km',
  status: 'idle',
  error: null,
  pagesRead: 0,
  pagesTotal: null,
  productCount: 0,
  expired: false,
  skippedFromPage: null,
  cancelled: false,
  ...over,
});

export const LIDL = savedFlyer({
  id: 'lidl',
  retailerName: 'Lidl',
  status: 'downloaded',
  pagesRead: 24,
  pagesTotal: 24,
  productCount: 42,
});
export const COOP = savedFlyer({
  id: 'coop',
  retailerName: 'Coop',
  status: 'downloading',
  pagesRead: 12,
  pagesTotal: 40,
});
export const CONAD = savedFlyer({ id: 'conad', retailerName: 'Conad', status: 'queued' });
export const EUROSPIN = savedFlyer({ id: 'eurospin', retailerName: 'Eurospin' });
export const MD = savedFlyer({
  id: 'md',
  retailerName: 'MD',
  status: 'error',
  error: 'pagina illeggibile',
});

/** The five flyers of the sketch: downloaded, downloading, queued, idle, failed. */
/** Senza `activity` il mock la ricava dall'elenco, come se tutta la coda fosse qui. */
type FlyersFixture = Omit<PlaceFlyers, 'activity'> & { activity?: QueueActivity };

const served = <T extends FlyersFixture>(p: T): T & PlaceFlyers => {
  const reading = p.flyers.find((f) => f.status === 'downloading');
  const activity = p.activity ?? {
    reading: reading
      ? {
          retailerName: reading.retailerName,
          title: reading.title,
          pagesRead: reading.pagesRead,
          pagesTotal: reading.pagesTotal,
        }
      : null,
    waiting: p.flyers.filter((f) => f.status === 'queued').length,
  };
  return { ...p, activity };
};

export const FLYERS: FlyersFixture = {
  scannedAt: new Date().toISOString(),
  flyers: [LIDL, COOP, CONAD, EUROSPIN, MD],
  queue: { state: 'active' },
  level: 'medium',
  searching: false,
};

export type Mock = {
  /** Le richieste in ordine d'arrivo ("POST /api/volantini/flyers"), e la fine dei PUT dei preset rallentati. */
  log: string[];
  puts: { path: string; body: unknown }[];
  posts: { path: string; body: unknown }[];
  patches: { path: string; body: unknown }[];
  deletes: string[];
  /** Lo stato che GET /state restituisce: un test può cambiarlo, come un'altra scheda. */
  state: VolantiniState;
};

const CATEGORIES = {
  superstore: { name: 'Iper e super', url: 'https://www.doveconviene.it/iper-e-super' },
  discount: { name: 'Discount', url: 'https://www.doveconviene.it/discount' },
};

const RETAILERS: Retailer[] = [
  {
    name: 'Conad',
    slug: 'conad',
    imageUrl: 'https://img.test/conad.png',
    category: CATEGORIES.superstore,
    kind: 'store',
  },
  {
    name: 'Lidl',
    slug: 'lidl',
    imageUrl: 'https://img.test/lidl.png',
    category: CATEGORIES.discount,
    kind: 'store',
  },
];

const STATUS: CatalogStatus = {
  updatedAt: new Date().toISOString(),
  count: 2,
  building: false,
  progress: null,
  error: null,
};

export const RIMINI = { name: 'Rimini', zip: '47921', lat: 44.0594, lng: 12.5683 };
export const BOLOGNA = { name: 'Bologna', zip: null, lat: 44.4949, lng: 11.3426 };

const NOW = Date.now();

const STATE: VolantiniState = {
  presets: [
    {
      id: 'spesa',
      name: 'Spesa',
      retailers: ['conad', 'lidl'],
      products: [{ name: 'latte' }, { name: 'pasta' }],
      createdAt: NOW,
      updatedAt: NOW,
    },
  ],
  activePresetId: 'spesa',
  place: RIMINI,
  shoppingList: [],
  categories: { list: [], byProduct: {} },
};

/** Tra una settimana: i prodotti non risultano scaduti. */
const validUntil = new Date(NOW + 7 * 86_400_000).toISOString().slice(0, 10);

/** Two downloaded flyers, each with one product: Conad's latte is on page 12. */
export const SEARCH: SearchResult = {
  flyers: [
    {
      name: 'Conad',
      slug: 'conad',
      imageUrl: 'https://img.test/conad-cover.png',
      category: CATEGORIES.superstore,
      url: 'https://www.doveconviene.it/volantino/conad',
      validUntil,
      products: [
        { name: 'Latte intero 1 l', imageUrl: null, price: 1.19, query: 'latte', page: 12 },
      ],
    },
    {
      name: 'Lidl',
      slug: 'lidl',
      imageUrl: 'https://img.test/lidl-cover.png',
      category: CATEGORIES.discount,
      url: 'https://www.doveconviene.it/volantino/lidl',
      validUntil,
      products: [{ name: 'Pasta penne', imageUrl: null, price: 0.89, query: 'pasta', page: 3 }],
    },
  ],
  notDownloaded: 0,
};

const IMPORT_SUMMARY: ImportSummary = {
  presets: [],
  activePreset: null,
  shoppingItems: 0,
  place: null,
  unresolved: [],
  canImport: false,
  reason: 'Nessun dato da importare.',
};

// Il build gira su :4173 e l'API su un'altra origine: servono gli header CORS.
export const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-methods': 'GET, PUT, POST, OPTIONS',
  'access-control-allow-headers': '*',
};

const bodyOf = (data: string | null): unknown => {
  if (!data) return null;
  try {
    return JSON.parse(data);
  } catch {
    return data;
  }
};

/** Il corpo di POST /search: una ricerca per preset. */
export interface SearchBody {
  retailers: { slug?: string; name: string }[];
  products: { name: string; expression?: string }[];
}

/** Intercetta nel browser ogni richiesta a **\/api/volantini/** con dati fissi. */
export async function mockVolantiniApi(
  /** Un contesto: tutte le sue pagine parlano con lo stesso server finto. */
  page: Page | BrowserContext,
  opts: {
    state?: Partial<VolantiniState>;
    /** The answer of Cerca; with a list, each search gives the next and the last repeats. */
    search?: SearchResult | SearchResult[];
    /** Answers a search from its body (wins over `search` when it returns a result). */
    searchFor?: (body: SearchBody) => SearchResult | null;
    /** Le ricerche con questo corpo rispondono 500. */
    failSearch?: (body: SearchBody) => boolean;
    importSummary?: ImportSummary;
    /** I PUT rispondono 500 (API in errore). */
    failPuts?: boolean;
    /** I volantini della località; con una lista, ogni lettura dà la successiva e l'ultima si ripete. */
    flyers?: FlyersFixture | FlyersFixture[];
    /** Le letture dei volantini oltre la prima arrivano solo dopo la prima risposta di Cerca. */
    holdFlyersUntilSearched?: boolean;
    /** La risposta di Scansiona (default: i primi volantini, senza errori). */
    scan?: Omit<ScanResult, 'activity'> & { activity?: QueueActivity };
    /** L'elenco insegne: stato e insegne (default: Conad e Lidl, aggiornato). */
    catalog?: { status?: Partial<CatalogStatus>; retailers?: Retailer[] };
    /** Gli acquisti salvati (default: nessuno). */
    purchases?: Purchase[];
    /** Quante chiusure di una spesa, le prime, rispondono 500. */
    failCloses?: number;
    /** Quante cancellazioni di un acquisto, le prime, rispondono 500. */
    failDeletes?: number;
    /** Il PUT dei preset risponde dopo tanti ms (e lo scrive in `log`). */
    slowPresetsMs?: number;
    /** I PUT di preset, impostazioni e lista cambiano lo stato che GET /state restituisce. */
    applyPuts?: boolean;
    /** Il PUT della lista della spesa risponde dopo tanti ms (e lo scrive in `log`). */
    slowShoppingMs?: number;
    /** Lo stato della ricerca automatica (default: accesa, mai girata). */
    autoScan?: { enabled?: boolean; ranAt?: string | null; queued?: number; errors?: string[] };
  } = {},
): Promise<Mock> {
  let purchases: Purchase[] = opts.purchases ?? [];
  let closesToFail = opts.failCloses ?? 0;
  let deletesToFail = opts.failDeletes ?? 0;
  const state: VolantiniState = { ...STATE, ...opts.state };
  const mock: Mock = { log: [], puts: [], posts: [], patches: [], deletes: [], state };
  const searches = Array.isArray(opts.search) ? opts.search : [opts.search ?? SEARCH];
  let searched = 0;
  const flyerReads = Array.isArray(opts.flyers) ? opts.flyers : [opts.flyers ?? FLYERS];
  let reads = 0;
  const retailers = opts.catalog?.retailers ?? RETAILERS;
  const catalogStatus: CatalogStatus = { ...STATUS, ...opts.catalog?.status };

  const json = (data: unknown) => ({
    status: 200,
    headers: { ...CORS, 'content-type': 'application/json' },
    body: JSON.stringify(data),
  });
  const empty = (status: number) => ({ status, headers: CORS });

  const get = (path: string) => {
    const routes: Record<string, unknown> = {
      '/api/volantini/state': state,
      '/api/volantini/retailers': retailers,
      '/api/volantini/retailers/status': catalogStatus,
      '/api/volantini/places': [{ ...BOLOGNA, label: 'Bologna, Emilia-Romagna, Italia' }],
      '/api/volantini/places/reverse': RIMINI,
      '/api/volantini/queue/level': { level: 'medium' },
      '/api/volantini/purchases': { purchases },
      '/api/volantini/auto-scan': {
        enabled: true,
        ranAt: null,
        queued: 0,
        errors: [],
        ...opts.autoScan,
      },
    };
    return path in routes ? json(routes[path]) : empty(404);
  };

  /** Con `applyPuts`: il PUT cambia lo stato, come farebbe il server. */
  const apply = (path: string, body: unknown) => {
    const b = body as Partial<VolantiniState> & { items?: VolantiniState['shoppingList'] };
    if (path === '/api/volantini/shopping-list' && b.items) state.shoppingList = b.items;
    if (path === '/api/volantini/presets' && b.presets) state.presets = b.presets;
    if (path === '/api/volantini/settings') {
      if (b.activePresetId !== undefined) state.activePresetId = b.activePresetId;
      if (b.place !== undefined) state.place = b.place;
    }
  };

  const put = (path: string, body: unknown) => {
    mock.puts.push({ path, body });
    if (opts.applyPuts && !opts.failPuts) {
      if (path === '/api/volantini/categories')
        state.categories = body as VolantiniState['categories'];
      else apply(path, body);
    }
    if (path === '/api/volantini/queue/level') return empty(204);
    if (!opts.failPuts) return empty(204);
    return {
      status: 500,
      headers: { ...CORS, 'content-type': 'application/json' },
      body: JSON.stringify({ message: 'errore finto' }),
    };
  };

  /** The next flyers read; with `holdFlyersUntilSearched`, the first until Cerca has been answered. */
  const nextFlyers = () => {
    if (opts.holdFlyersUntilSearched && searched === 0) return flyerReads[0];
    const next = flyerReads[Math.min(reads, flyerReads.length - 1)];
    reads += 1;
    return next;
  };

  /** The search and flyers routes: the search answer, flyer reads, scan and the 204 actions. */
  const searchPost = (path: string, body: unknown) => {
    if (path === '/api/volantini/search') {
      if (opts.failSearch?.(body as SearchBody)) return empty(500);
      const custom = opts.searchFor?.(body as SearchBody);
      if (custom) return json(custom);
      const next = searches[Math.min(searched, searches.length - 1)];
      searched += 1;
      return json(next);
    }
    if (path === '/api/volantini/flyers') return json(served(nextFlyers()));
    if (path === '/api/volantini/scan') {
      return json(served(opts.scan ?? { ...flyerReads[0], errors: [] }));
    }
    const actions = ['/flyers/download', '/flyers/cancel', '/flyers/read-all', '/queue/resume'];
    return actions.some((a) => path === `/api/volantini${a}`) ? empty(204) : null;
  };

  const importPost = (path: string) => {
    if (path === '/api/volantini/import/preview') return json(opts.importSummary ?? IMPORT_SUMMARY);
    if (path === '/api/volantini/import') {
      const summary = opts.importSummary ?? IMPORT_SUMMARY;
      if (summary.canImport) return { ...json(summary), status: 201 };
      return {
        status: 409,
        headers: { ...CORS, 'content-type': 'application/json' },
        body: JSON.stringify({ code: 409, message: summary.reason }),
      };
    }
    return null;
  };

  const post = (path: string, body: unknown) => {
    mock.posts.push({ path, body });
    const answer = searchPost(path, body) ?? importPost(path);
    if (answer) return answer;
    if (path === '/api/volantini/retailers/update') return json(STATUS);
    if (path === '/api/volantini/purchases/close') {
      if (closesToFail > 0) {
        closesToFail -= 1;
        return { ...json({ message: 'errore finto' }), status: 500 };
      }
      const closed = body as { purchases: Omit<Purchase, 'recordedAt'>[] };
      const recordedAt = new Date().toISOString();
      purchases = [...closed.purchases.map((p) => ({ ...p, recordedAt })), ...purchases];
      return empty(204);
    }
    return empty(404);
  };

  /** Correzione e cancellazione di un acquisto: /api/volantini/purchases/{id}. */
  const purchase = (method: 'PATCH' | 'DELETE', path: string, body: unknown) => {
    const id = decodeURIComponent(path.slice('/api/volantini/purchases/'.length));
    const found = purchases.find((p) => p.id === id);
    if (method === 'DELETE') {
      mock.deletes.push(path);
      if (deletesToFail > 0) {
        deletesToFail--;
        return empty(500);
      }
      purchases = purchases.filter((p) => p.id !== id);
      return empty(found ? 204 : 404);
    }
    mock.patches.push({ path, body });
    if (!found) return empty(404);
    const fixed = { ...found, ...(body as Partial<Purchase>) };
    purchases = purchases.map((p) => (p.id === id ? fixed : p));
    return json(fixed);
  };

  await page.route('**/api/volantini/**', async (route) => {
    const request = route.request();
    const { pathname } = new URL(request.url());
    const path = pathname.slice(pathname.indexOf('/api/volantini'));
    const body = bodyOf(request.postData());
    if (request.method() !== 'OPTIONS') mock.log.push(`${request.method()} ${path}`);
    switch (request.method()) {
      case 'OPTIONS':
        return route.fulfill(empty(204));
      case 'GET':
        return route.fulfill(get(path));
      case 'PUT': {
        const slow =
          path === '/api/volantini/presets'
            ? opts.slowPresetsMs
            : path === '/api/volantini/shopping-list'
              ? opts.slowShoppingMs
              : undefined;
        if (slow) {
          await new Promise((resolve) => setTimeout(resolve, slow));
          await route.fulfill(put(path, body));
          mock.log.push(`PUT ${path} fatto`);
          return;
        }
        return route.fulfill(put(path, body));
      }
      case 'POST':
        return route.fulfill(post(path, body));
      case 'PATCH':
      case 'DELETE':
        return route.fulfill(purchase(request.method() as 'PATCH' | 'DELETE', path, body));
      default:
        return route.fulfill(empty(404));
    }
  });
  // La Dispensa vuota: dopo «Ho fatto la spesa» la finestra «Metti in dispensa» la legge.
  // Un test che la vuole piena chiama `mockDispensaApi` dopo, e quella vince.
  await page.route('**/api/dispensa/**', (route) =>
    route.fulfill(route.request().method() === 'GET' ? json([]) : empty(404)),
  );

  return mock;
}
