// Lo stato di Volantini: la logica di App.tsx, usePresets e useShoppingList di
// dove-conviene. Lo stato arriva da GET /api/volantini/state invece che dal
// localStorage e ogni cambiamento successivo si salva con un PUT.
import type { ApiClient } from '@rc/api-client';
import {
  applyDraft,
  createPreset as buildPreset,
  type CloseLine,
  closeShop,
  DEFAULT_PLACE,
  itemKey,
  keepKnown,
  localDay,
  mostRecent,
  NO_CATEGORIES,
  type Place,
  type Preset,
  type PresetDraft,
  type ProductCategories,
  type ProductQuery,
  type Purchase,
  type PurchasePatch,
  type RowData,
  resolveLegacyRetailers,
  type SavedFlyer,
  type ShoppingItem,
  toBuyCount,
  toggleItem,
  toSelection,
  withoutItem,
  withoutPurchased,
  withPurchased,
  withQuantity,
} from '@rc/dc/model';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { makeApiClient } from '../../../lib/api.ts';
import { knownRetailers } from './retailers.ts';
import { createSaver, type SaveState } from './saver.ts';
import { shouldRepeat } from './search.ts';
import { searchBlocker } from './searchBlocker.ts';
import { type CatalogState, useCatalog } from './useCatalog.ts';
import { type FlyersState, useFlyers } from './useFlyers.ts';
import { useSearch } from './useSearch.ts';

export type Purchases = {
  /** null finché non si sono letti. */
  list: Purchase[] | null;
  /** Perché l'ultima lettura, correzione o cancellazione non è riuscita. */
  error: string | null;
  /**
   * Chiude la lista di un'insegna (`forced`: chiusura d'obbligo, con la data di
   * fine dei volantini). `closingId` resta lo stesso nei tentativi di una stessa
   * chiusura: gli id degli acquisti ne derivano, così riprovare non li duplica.
   * null se è andata, altrimenti il perché (lo mostra la finestra, non resta in `error`).
   */
  close(
    shop: string,
    lines: CloseLine[],
    forced: boolean,
    closingId: string,
  ): Promise<string | null>;
  update(id: string, patch: PurchasePatch): Promise<boolean>;
  /** Rilegge gli acquisti (un'altra scheda li ha cambiati). */
  reload(): Promise<void>;
  remove(id: string): Promise<boolean>;
};

export type Volantini = {
  ready: boolean;
  loadError: string | null;
  save: SaveState;
  catalog: CatalogState;
  presets: Preset[];
  active: Preset | null;
  activeId: string | null;
  selectPreset(id: string): void;
  createPreset(d: PresetDraft): Preset;
  updatePreset(id: string, d: PresetDraft): void;
  removePreset(id: string): void;
  /** Le categorie dei prodotti, valide per tutti i preset. */
  categories: ProductCategories;
  /** Si salva subito, anche da dentro la finestra di un preset. */
  changeCategories(update: (prev: ProductCategories) => ProductCategories): void;
  shopping: {
    items: ShoppingItem[];
    toBuy: number;
    has(r: RowData): boolean;
    /** Quanti prenderne, o null se non è in lista. */
    quantity(r: RowData): number | null;
    toggle(r: RowData): void;
    setQuantity(key: string, quantity: number): void;
    setPurchased(key: string, v: boolean): void;
    remove(key: string): void;
    removePurchased(retailer: string | null): void;
  };
  purchases: Purchases;
  place: Place;
  setPlace(p: Place): void;
  /** The flyers of the place for the retailers of every preset: the queue reads them all. */
  flyers: FlyersState;
  /** The flyers of the active preset's retailers. */
  activeFlyers: SavedFlyer[];
  search: ReturnType<typeof useSearch>;
  searchBlocker: string | null;
  /** Downloaded flyers near the place; null until they are known. */
  downloaded: number | null;
  startSearch(): void;
  /** How many offers a rule finds among the active preset's read flyers; null when it can't tell. */
  previewRule(rule: ProductQuery): Promise<number | null>;
  /** Rilegge lo stato dal server (dopo un'importazione), senza salvare nulla. */
  reload(): Promise<void>;
};

/** Preset attivo e località come si salvano: località null finché non se ne sceglie una. */
interface Settings {
  activePresetId: string | null;
  place: Place | null;
}

const UNREADABLE = 'Non riesco a leggere i tuoi dati di Volantini dal server: è acceso?';
const UNREACHABLE = 'il server non risponde, è acceso?';

const messageOf = (error: unknown): string | null =>
  typeof error === 'object' && error !== null && 'message' in error ? String(error.message) : null;

/** Attende un PUT; uno stato d'errore o la rete giù lo fanno fallire con il motivo. */
async function put(request: Promise<{ error?: unknown; response: Response }>): Promise<void> {
  const sent = await request.catch(() => null);
  if (!sent) throw new Error(UNREACHABLE);
  if (!sent.response.ok) {
    throw new Error(messageOf(sent.error) ?? `il server ha risposto ${sent.response.status}`);
  }
}

/**
 * Un valore salvato: `change` lo aggiorna e lo manda al saver, `load` ci mette
 * quello che il server ha già, senza rimandarglielo. Prima del caricamento non
 * si salva niente; `disarm` torna a quello stato finché un `load` non riesce.
 */
function useSavedState<T>(initial: T, saver: { push(value: T): void }) {
  const [value, setValue] = useState(initial);
  // L'ultimo valore, anche tra un cambiamento e il render successivo.
  const latest = useRef(initial);
  const loaded = useRef(false);
  const load = (next: T) => {
    latest.current = next;
    loaded.current = true;
    setValue(next);
  };
  const change = (update: (prev: T) => T): T => {
    const next = update(latest.current);
    latest.current = next;
    setValue(next);
    if (loaded.current) saver.push(next);
    return next;
  };
  const disarm = () => {
    loaded.current = false;
  };
  return [value, change, load, disarm] as const;
}

type SaveKey = 'presets' | 'settings' | 'shopping' | 'categories';
const SAVED: SaveState = { saving: false, error: null };

function useSavers(client: ApiClient, announce: () => void) {
  const [states, setStates] = useState<Record<SaveKey, SaveState>>({
    presets: SAVED,
    settings: SAVED,
    shopping: SAVED,
    categories: SAVED,
  });
  const [savers] = useState(() => {
    const track = (key: SaveKey) => (s: SaveState) => setStates((prev) => ({ ...prev, [key]: s }));
    return {
      presets: createSaver<Preset[]>(
        (presets) =>
          put(client.PUT('/api/volantini/presets', { body: { presets } })).then(announce),
        track('presets'),
      ),
      // place null: nessuna località scelta (si mostra DEFAULT_PLACE).
      settings: createSaver<Settings>(
        (s) => put(client.PUT('/api/volantini/settings', { body: s })).then(announce),
        track('settings'),
      ),
      shopping: createSaver<ShoppingItem[]>(
        (items) =>
          put(client.PUT('/api/volantini/shopping-list', { body: { items } })).then(announce),
        track('shopping'),
      ),
      categories: createSaver<ProductCategories>(
        (c) => put(client.PUT('/api/volantini/categories', { body: c })).then(announce),
        track('categories'),
      ),
    };
  });
  const all = Object.values(states);
  const save: SaveState = {
    saving: all.some((s) => s.saving),
    error: all.find((s) => s.error)?.error ?? null,
  };
  return { savers, save };
}

/** Il motivo da mostrare: fetch rifiuta con un TypeError (in inglese) quando la rete è giù. */
const failure = (err: unknown) =>
  err instanceof TypeError ? UNREACHABLE : err instanceof Error ? err.message : String(err);

/** Gli acquisti: letti all'apertura, scritti chiudendo una lista, corretti uno per uno. */
function usePurchases(
  client: ApiClient,
  items: ShoppingItem[],
  shoppingSaver: { idle(): Promise<void>; saved(): void },
  loadItems: (items: ShoppingItem[]) => void,
  announce: () => void,
): Purchases {
  const [list, setList] = useState<Purchase[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const read = async () => {
    try {
      const { data, response } = await client.GET('/api/volantini/purchases');
      if (!response.ok || !data) throw new Error(`il server ha risposto ${response.status}`);
      setList(data.purchases);
    } catch (err) {
      // Restano quelli di prima; la prossima chiusura li rilegge.
      setError(`Acquisti non letti: ${failure(err)}`);
    }
  };
  // biome-ignore lint/correctness/useExhaustiveDependencies: si leggono una volta per client
  useEffect(() => {
    void read();
  }, [client]);

  const close = async (shop: string, lines: CloseLine[], forced: boolean, closingId: string) => {
    // Un salvataggio della lista ancora in corso arriverebbe dopo e rimetterebbe le voci comprate.
    await shoppingSaver.idle();
    const now = new Date();
    // L'id di un acquisto dipende dalla riga della finestra, non dall'ordine delle spunte:
    // la stessa voce ha lo stesso id a ogni tentativo.
    const row = new Map(lines.map((l, i) => [l.key, i]));
    const { purchases: made, keep } = closeShop(items, shop, lines, {
      day: forced ? null : localDay(now),
      now,
      newId: (key) => `${closingId}-${row.get(key) ?? key}`,
    });
    try {
      await put(
        client.POST('/api/volantini/purchases/close', {
          body: { purchases: made, shoppingList: keep },
        }),
      );
    } catch (err) {
      return `Spesa non registrata: ${failure(err)}`;
    }
    // La chiusura ha già salvato la lista nuova: si carica senza rimandarla, e un
    // «Non salvato» della lista di prima non vale più.
    loadItems(keep);
    shoppingSaver.saved();
    announce();
    await read();
    return null;
  };

  const update = async (id: string, patch: PurchasePatch) => {
    try {
      const { data, response } = await client.PATCH('/api/volantini/purchases/{id}', {
        params: { path: { id } },
        body: patch,
      });
      if (!response.ok || !data) throw new Error(`il server ha risposto ${response.status}`);
      setList((prev) => prev?.map((p) => (p.id === id ? data : p)) ?? null);
      setError(null);
      announce();
      return true;
    } catch (err) {
      setError(`Acquisto non corretto: ${failure(err)}`);
      return false;
    }
  };

  const remove = async (id: string) => {
    try {
      await put(client.DELETE('/api/volantini/purchases/{id}', { params: { path: { id } } }));
      setList((prev) => prev?.filter((p) => p.id !== id) ?? null);
      setError(null);
      announce();
      return true;
    } catch (err) {
      setError(`Acquisto non cancellato: ${failure(err)}`);
      return false;
    }
  };

  return { list, error, close, update, remove, reload: read };
}

/**
 * Le altre schede di Volantini nello stesso browser. Restituisce `announce`, da
 * chiamare dopo un salvataggio: le altre chiamano `onChange` e rileggono. Lo
 * chiama anche il ritorno in vista della scheda (cambi fatti da un altro browser).
 */
function useOtherTabs(onChange: () => void): () => void {
  const channel = useRef<BroadcastChannel | null>(null);
  const handler = useRef(onChange);
  useEffect(() => {
    handler.current = onChange;
  });
  useEffect(() => {
    const visible = () => {
      if (document.visibilityState === 'visible') handler.current();
    };
    document.addEventListener('visibilitychange', visible);
    if (typeof BroadcastChannel !== 'undefined') {
      channel.current = new BroadcastChannel('rc-volantini');
      channel.current.onmessage = () => handler.current();
    }
    return () => {
      document.removeEventListener('visibilitychange', visible);
      channel.current?.close();
      channel.current = null;
    };
  }, []);
  return useCallback(() => channel.current?.postMessage('salvato'), []);
}

/** Il preset attivo salvato se esiste ancora, altrimenti il più recente. */
const initialActiveId = (presets: readonly Preset[], stored: string | null): string | null =>
  presets.some((p) => p.id === stored) ? stored : (mostRecent(presets)?.id ?? null);

function useVolantiniState(client: ApiClient): Volantini {
  const catalog = useCatalog(client);
  const search = useSearch(client);
  // Le altre schede aperte: quando salvano, questa rilegge (e quando torna in vista).
  const announce = useOtherTabs(() => void refresh());
  const { savers, save } = useSavers(client, announce);
  const [stored, savePresets, loadPresets, disarmPresets] = useSavedState<Preset[]>(
    [],
    savers.presets,
  );
  const [settings, saveSettings, loadSettings, disarmSettings] = useSavedState<Settings>(
    { activePresetId: null, place: null },
    savers.settings,
  );
  const [items, saveItems, loadItems, disarmItems] = useSavedState<ShoppingItem[]>(
    [],
    savers.shopping,
  );
  const [categories, saveCategories, loadCategories, disarmCategories] =
    useSavedState<ProductCategories>(NO_CATEGORIES, savers.categories);
  // I cambiamenti fatti qui: una rilettura partita prima di uno di questi non lo cancella.
  const localChanges = useRef(0);
  const counted =
    <T,>(change: (update: (prev: T) => T) => T) =>
    (update: (prev: T) => T): T => {
      localChanges.current += 1;
      return change(update);
    };
  const changePresets = counted(savePresets);
  const changeSettings = counted(saveSettings);
  const changeItems = counted(saveItems);
  const changeCategories = counted(saveCategories);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  /** GET /state; null se non è andato a buon fine. */
  const fetchState = async () => {
    try {
      const { data, response } = await client.GET('/api/volantini/state');
      return response.ok && data ? data : null;
    } catch {
      return null;
    }
  };
  /** Mette lo stato letto senza rimandarlo ai saver. */
  const applyState = (data: NonNullable<Awaited<ReturnType<typeof fetchState>>>) => {
    loadPresets(data.presets);
    loadSettings({
      activePresetId: initialActiveId(data.presets, data.activePresetId),
      place: data.place,
    });
    loadItems(data.shoppingList);
    loadCategories(data.categories);
  };
  /** GET /state e lo mette nello stato; true se è andato a buon fine. */
  const loadState = async (): Promise<boolean> => {
    const data = await fetchState();
    if (data) applyState(data);
    return data !== null;
  };
  const mounted = useRef(true);

  // biome-ignore lint/correctness/useExhaustiveDependencies: loadState imposta solo lo stato; si carica una volta per client
  useEffect(() => {
    mounted.current = true;
    void loadState().then((ok) => {
      if (!mounted.current) return;
      if (ok) setReady(true);
      else setLoadError(UNREADABLE);
    });
    return () => {
      mounted.current = false;
    };
  }, [client]);

  // Dopo un'importazione: lo stesso caricamento del primo avvio, ricerca azzerata.
  // I salvataggi si fermano subito: fino all'arrivo dello stato nuovo, un
  // cambiamento salverebbe quello vecchio sopra i dati appena importati.
  const reload = async () => {
    disarmPresets();
    disarmSettings();
    disarmItems();
    disarmCategories();
    if (await loadState()) {
      search.reset();
      setLoadError(null);
      setReady(true);
    } else {
      // Restano fermi, e la pagina nascosta, finché "Riprova" non rilegge lo stato.
      setReady(false);
      setLoadError(UNREADABLE);
    }
  };

  // ---- presets (usePresets) ----

  const known = useMemo(() => new Set(catalog.retailers.map((r) => r.slug)), [catalog.retailers]);
  // Presets saved by name get their slugs here, as in dove-conviene. (The server
  // has no column for the names: the import resolves them before saving.)
  const presets = useMemo(
    () =>
      catalog.retailers.length === 0
        ? stored
        : stored.map((p) => resolveLegacyRetailers(p, catalog.retailers)),
    [stored, catalog.retailers],
  );
  const activeId = settings.activePresetId;
  const active = presets.find((p) => p.id === activeId) ?? null;
  const setActiveId = (id: string | null) => changeSettings((s) => ({ ...s, activePresetId: id }));

  const selectPreset = (id: string) => {
    setActiveId(id);
    search.reset();
  };

  const createPreset = (draft: PresetDraft): Preset => {
    const preset = buildPreset({ ...draft, retailers: keepKnown(draft.retailers, known) });
    changePresets((prev) => [...prev, preset]);
    setActiveId(preset.id);
    search.reset();
    return preset;
  };

  const updatePreset = (id: string, draft: PresetDraft) => {
    changePresets((prev) => prev.map((p) => (p.id === id ? applyDraft(p, draft, known) : p)));
    // The results no longer match the edited preset.
    if (id === activeId) search.reset();
  };

  const removePreset = (id: string) => {
    const left = changePresets((prev) => prev.filter((p) => p.id !== id));
    if (activeId === id) {
      search.reset();
      setActiveId(mostRecent(left)?.id ?? null);
    }
  };

  // ---- shopping list (useShoppingList) ----

  // Asked once per result row on every render: a map, not a scan.
  const quantities = useMemo(() => new Map(items.map((i) => [itemKey(i), i.quantity])), [items]);
  const shopping: Volantini['shopping'] = {
    items,
    toBuy: toBuyCount(items),
    has: (row) => quantities.has(itemKey(row)),
    quantity: (row) => quantities.get(itemKey(row)) ?? null,
    toggle: (row) => changeItems((prev) => toggleItem(prev, row)),
    setQuantity: (key, quantity) => changeItems((prev) => withQuantity(prev, key, quantity)),
    setPurchased: (key, purchased) => changeItems((prev) => withPurchased(prev, key, purchased)),
    remove: (key) => changeItems((prev) => withoutItem(prev, key)),
    removePurchased: (retailer) => changeItems((prev) => withoutPurchased(prev, retailer)),
  };

  // ---- purchases ----

  const purchases = usePurchases(client, items, savers.shopping, loadItems, announce);

  /**
   * Quello che un'altra scheda ha salvato. Si rilegge a salvataggi finiti, e si
   * scarta se nel frattempo qui è cambiato qualcosa: vale l'ultimo cambiamento.
   */
  const refresh = async () => {
    if (!ready) return;
    await Promise.all([
      savers.presets.idle(),
      savers.settings.idle(),
      savers.shopping.idle(),
      savers.categories.idle(),
    ]);
    const before = localChanges.current;
    const data = await fetchState();
    if (data && mounted.current && localChanges.current === before) applyState(data);
    await purchases.reload();
  };

  // ---- place ----

  // Nessuna località scelta: Rimini come in dove-conviene, ma non si salva.
  const place = settings.place ?? DEFAULT_PLACE;
  // Results belong to a place: another place means another search.
  const setPlace = (next: Place) => {
    changeSettings((s) => ({ ...s, place: next }));
    search.reset();
  };

  // ---- flyers ----

  // Nothing to read until the preset's retailers are known to the catalog.
  const allSlugs = useMemo(() => [...new Set(presets.flatMap((p) => p.retailers))], [presets]);
  const flyerRetailers = knownRetailers(allSlugs, catalog.bySlug);
  const flyers = useFlyers(
    client,
    flyerRetailers.length > 0 ? { place, retailers: flyerRetailers.map(toSelection) } : null,
    // Un'insegna nuova: il server la cerca quando ha salvato i preset.
    savers.presets.idle,
  );

  // Offerte guarda solo le insegne del preset attivo.
  const activeSlugs = new Set(active?.retailers ?? []);
  const activeFlyers = (flyers.data?.flyers ?? []).filter(
    (f) => f.retailerSlug !== null && activeSlugs.has(f.retailerSlug),
  );
  const downloadedFlyers = flyers.data
    ? activeFlyers.filter((f) => f.status === 'downloaded').map((f) => f.id)
    : null;
  const downloaded = downloadedFlyers?.length ?? null;
  const blocker = searchBlocker(active, catalog, downloaded);

  const searchRequest = () =>
    active && !blocker
      ? {
          place,
          retailers: knownRetailers(active.retailers, catalog.bySlug).map(toSelection),
          products: active.products,
        }
      : null;

  const downloadedKey = downloadedFlyers ? [...downloadedFlyers].sort().join(',') : null;
  // The downloaded flyers each search started with, to tell when it went stale.
  const keyAtStart = useRef<string | null>(null);
  const run = (repeat: boolean) => {
    const request = searchRequest();
    if (!request) return;
    keyAtStart.current = downloadedKey;
    void search.start(request, { repeat });
  };
  const startSearch = () => run(false);

  const previewRule = async (rule: ProductQuery): Promise<number | null> => {
    const retailers = active ? knownRetailers(active.retailers, catalog.bySlug) : [];
    if (retailers.length === 0 || !downloaded) return null;
    try {
      const { data, response } = await client.POST('/api/volantini/search', {
        body: {
          place: { ...place },
          retailers: retailers.map((r) => ({ ...toSelection(r) })),
          products: [{ ...rule }],
        },
      });
      if (!response.ok || !data) return null;
      return data.flyers.reduce((n, f) => n + (f.products?.length ?? 0), 0);
    } catch {
      return null;
    }
  };

  // A flyer that finishes downloading (or goes away) changes what a search
  // finds, even while it runs: once the search is done it repeats by itself,
  // keeping the filters.
  // biome-ignore lint/correctness/useExhaustiveDependencies: only the flyers or the phase can call for a repeat; run reads the latest request
  useEffect(() => {
    if (shouldRepeat(search.phase, keyAtStart.current, downloadedKey)) run(true);
  }, [downloadedKey, search.phase]);

  return {
    ready,
    loadError,
    save,
    catalog,
    presets,
    active,
    activeId,
    selectPreset,
    createPreset,
    updatePreset,
    removePreset,
    categories,
    changeCategories: (update) => void changeCategories(update),
    shopping,
    purchases,
    place,
    setPlace,
    flyers,
    activeFlyers,
    search,
    searchBlocker: blocker,
    downloaded,
    startSearch,
    previewRule,
    reload,
  };
}

const VolantiniContext = createContext<Volantini | null>(null);

/**
 * Monta il client API (una sola volta) e lo stato di Volantini. Sta nel layout:
 * la ricerca sopravvive al cambio di pagina.
 */
export function VolantiniProvider({ children }: { children: ReactNode }) {
  const client = useMemo(() => makeApiClient(), []);
  const state = useVolantiniState(client);
  return <VolantiniContext.Provider value={state}>{children}</VolantiniContext.Provider>;
}

export function useVolantini(): Volantini {
  const ctx = useContext(VolantiniContext);
  if (!ctx) throw new Error('useVolantini fuori da VolantiniProvider');
  return ctx;
}
