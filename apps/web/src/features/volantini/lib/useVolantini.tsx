// Lo stato di Volantini: la logica di App.tsx, usePresets e useShoppingList di
// dove-conviene. Lo stato arriva da GET /api/volantini/state invece che dal
// localStorage e ogni cambiamento successivo si salva con un PUT.
import type { ApiClient } from '@rc/api-client';
import {
  applyDraft,
  createPreset as buildPreset,
  DEFAULT_PLACE,
  itemKey,
  keepKnown,
  mostRecent,
  type Place,
  type Preset,
  type PresetDraft,
  type RowData,
  resolveLegacyRetailers,
  type ShoppingItem,
  toBuyCount,
  toggleItem,
  withoutExpired,
  withoutItem,
  withoutPurchased,
  withPurchased,
} from '@rc/dc/model';
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

import { makeApiClient } from '../../../lib/api.ts';
import { downloadedIds } from './flyers.ts';
import { knownRetailers, toSelection } from './retailers.ts';
import { createSaver, type SaveState } from './saver.ts';
import { searchBlocker } from './searchBlocker.ts';
import { type CatalogState, useCatalog } from './useCatalog.ts';
import { type FlyersState, useFlyers } from './useFlyers.ts';
import { type EditorOpeners, type PresetDialogs, usePresetEditor } from './usePresetEditor.ts';
import { useSearch } from './useSearch.ts';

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
  shopping: {
    items: ShoppingItem[];
    toBuy: number;
    has(r: RowData): boolean;
    toggle(r: RowData): void;
    setPurchased(key: string, v: boolean): void;
    remove(key: string): void;
    removePurchased(retailer: string | null): void;
    removeExpired(retailer: string | null): void;
  };
  place: Place;
  setPlace(p: Place): void;
  /** The flyers found for the active preset's place and retailers. */
  flyers: FlyersState;
  search: ReturnType<typeof useSearch>;
  searchBlocker: string | null;
  /** Downloaded flyers near the place; null until they are known. */
  downloaded: number | null;
  startSearch(): void;
  /** Rilegge lo stato dal server (dopo un'importazione), senza salvare nulla. */
  reload(): Promise<void>;
  editor: EditorOpeners;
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

type SaveKey = 'presets' | 'settings' | 'shopping';
const SAVED: SaveState = { saving: false, error: null };

function useSavers(client: ApiClient) {
  const [states, setStates] = useState<Record<SaveKey, SaveState>>({
    presets: SAVED,
    settings: SAVED,
    shopping: SAVED,
  });
  const [savers] = useState(() => {
    const track = (key: SaveKey) => (s: SaveState) => setStates((prev) => ({ ...prev, [key]: s }));
    return {
      presets: createSaver<Preset[]>(
        (presets) => put(client.PUT('/api/volantini/presets', { body: { presets } })),
        track('presets'),
      ),
      // place null: nessuna località scelta (si mostra DEFAULT_PLACE).
      settings: createSaver<Settings>(
        (s) => put(client.PUT('/api/volantini/settings', { body: s })),
        track('settings'),
      ),
      shopping: createSaver<ShoppingItem[]>(
        (items) => put(client.PUT('/api/volantini/shopping-list', { body: { items } })),
        track('shopping'),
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

/** Il preset attivo salvato se esiste ancora, altrimenti il più recente. */
const initialActiveId = (presets: readonly Preset[], stored: string | null): string | null =>
  presets.some((p) => p.id === stored) ? stored : (mostRecent(presets)?.id ?? null);

function useVolantiniState(client: ApiClient): { volantini: Volantini; dialogs: PresetDialogs } {
  const catalog = useCatalog(client);
  const search = useSearch(client);
  const { savers, save } = useSavers(client);
  const [stored, changePresets, loadPresets, disarmPresets] = useSavedState<Preset[]>(
    [],
    savers.presets,
  );
  const [settings, changeSettings, loadSettings, disarmSettings] = useSavedState<Settings>(
    { activePresetId: null, place: null },
    savers.settings,
  );
  const [items, changeItems, loadItems, disarmItems] = useSavedState<ShoppingItem[]>(
    [],
    savers.shopping,
  );
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  /** GET /state e lo mette nello stato senza rimandarlo ai saver; true se è andato a buon fine. */
  const loadState = async (): Promise<boolean> => {
    try {
      const { data, response } = await client.GET('/api/volantini/state');
      if (!response.ok || !data) return false;
      loadPresets(data.presets);
      loadSettings({
        activePresetId: initialActiveId(data.presets, data.activePresetId),
        place: data.place,
      });
      loadItems(data.shoppingList);
      return true;
    } catch {
      return false;
    }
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

  const { editor, dialogs } = usePresetEditor(presets, {
    create: createPreset,
    update: updatePreset,
    remove: removePreset,
  });

  // ---- shopping list (useShoppingList) ----

  // Asked once per result row on every render: a set, not a scan.
  const keys = useMemo(() => new Set(items.map(itemKey)), [items]);
  const shopping: Volantini['shopping'] = {
    items,
    toBuy: toBuyCount(items),
    has: (row) => keys.has(itemKey(row)),
    toggle: (row) => changeItems((prev) => toggleItem(prev, row)),
    setPurchased: (key, purchased) => changeItems((prev) => withPurchased(prev, key, purchased)),
    remove: (key) => changeItems((prev) => withoutItem(prev, key)),
    removePurchased: (retailer) => changeItems((prev) => withoutPurchased(prev, retailer)),
    removeExpired: (retailer) => changeItems((prev) => withoutExpired(prev, new Date(), retailer)),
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
  const flyerRetailers = active ? knownRetailers(active.retailers, catalog.bySlug) : [];
  const flyers = useFlyers(
    client,
    flyerRetailers.length > 0 ? { place, retailers: flyerRetailers.map(toSelection) } : null,
  );

  // ---- search ----

  const downloadedFlyers = downloadedIds(flyers.data);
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

  const startSearch = () => {
    const request = searchRequest();
    if (request) void search.start(request);
  };

  // A flyer that finishes downloading (or goes away) changes what a search
  // finds: a search already on screen repeats by itself, keeping its filters.
  // Not on the first read of the flyers, and not while a search is running.
  const downloadedKey = downloadedFlyers ? [...downloadedFlyers].sort().join(',') : null;
  const lastKey = useRef<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a change of the downloaded flyers repeats the search; it reads the latest request
  useEffect(() => {
    const before = lastKey.current;
    lastKey.current = downloadedKey;
    if (before === null || downloadedKey === null || before === downloadedKey) return;
    if (search.phase !== 'done') return;
    const request = searchRequest();
    if (request) void search.start(request, { repeat: true });
  }, [downloadedKey]);

  return {
    volantini: {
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
      shopping,
      place,
      setPlace,
      flyers,
      search,
      searchBlocker: blocker,
      downloaded,
      startSearch,
      reload,
      editor,
    },
    dialogs,
  };
}

const VolantiniContext = createContext<{ volantini: Volantini; dialogs: PresetDialogs } | null>(
  null,
);

/**
 * Monta il client API (una sola volta) e lo stato di Volantini. Sta nel layout:
 * la ricerca sopravvive al cambio di pagina.
 */
export function VolantiniProvider({ children }: { children: ReactNode }) {
  const client = useMemo(() => makeApiClient(), []);
  const state = useVolantiniState(client);
  return <VolantiniContext.Provider value={state}>{children}</VolantiniContext.Provider>;
}

const useVolantiniContext = () => {
  const ctx = useContext(VolantiniContext);
  if (!ctx) throw new Error('useVolantini fuori da VolantiniProvider');
  return ctx;
};

export function useVolantini(): Volantini {
  return useVolantiniContext().volantini;
}

/** Lo stato dell'editor dei preset e della conferma di eliminazione, per il layout. */
export function usePresetDialogs(): PresetDialogs {
  return useVolantiniContext().dialogs;
}
