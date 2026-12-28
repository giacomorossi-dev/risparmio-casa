import type { ApiClient, Schemas } from '@rc/api-client';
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

import { apiBaseUrl, makeApiClient } from '../../../lib/api.ts';
import type { DispensaGroup, DispensaProduct, DispensaSection, DispensaStore } from './stock.ts';

type GroupInput = Schemas['DispensaGroupInput'];
type ProductInput = Schemas['DispensaProductInput'];
type MovementInput = Schemas['DispensaMovementInput'];
type StoreInput = Schemas['DispensaStoreInput'];
type SectionInput = Schemas['DispensaSectionInput'];
type SectionPatch = Schemas['DispensaSectionPatch'];

/** Com'è andato il salvataggio di un prodotto con la sua foto. */
export type SaveResult = 'saved' | 'photo-failed' | 'failed';
export type SavedProduct = { result: SaveResult; id: string | null };
/** Dove va il fuoco tornando alla tabella: su una variante, su una voce o su «Nuova voce». */
export type ReturnFocus = { productId: string } | { groupId: string } | 'new' | null;

type DispensaState = {
  groups: DispensaGroup[];
  products: DispensaProduct[];
  stores: DispensaStore[];
  sections: DispensaSection[];
  loading: boolean;
  /** Almeno una lettura riuscita: senza, un elenco vuoto non vuol dire dispensa vuota. */
  loaded: boolean;
  error: string | null;
  reload: () => Promise<void>;
  /**
   * Lo scrive la pagina del prodotto prima di tornare alla tabella; la tabella lo legge,
   * mette lì il fuoco e lo azzera.
   */
  returnFocus: { current: ReturnFocus };
  // voci
  /** Crea (`id` assente) o modifica la voce; l'id della voce salvata, `null` se non va. */
  saveGroup: (id: string | undefined, input: GroupInput) => Promise<string | null>;
  updateGroup: (id: string, input: Partial<GroupInput>) => Promise<boolean>;
  deleteGroup: (id: string) => Promise<boolean>;
  // prodotti
  /**
   * Crea (`id` assente) o modifica il prodotto, poi la foto: `Blob` la mette, `null` la
   * toglie, `undefined` la lascia. Una sola rilettura alla fine. Restituisce anche l'id
   * del prodotto creato o modificato (`null` se non si è salvato).
   */
  saveProduct: (
    id: string | undefined,
    input: ProductInput,
    photo: Blob | null | undefined,
  ) => Promise<SavedProduct>;
  updateProduct: (id: string, input: Partial<ProductInput>) => Promise<boolean>;
  deleteProduct: (id: string) => Promise<boolean>;
  // movimenti
  addMovement: (productId: string, input: MovementInput) => Promise<boolean>;
  // negozi
  createStore: (input: StoreInput) => Promise<boolean>;
  updateStore: (id: string, input: Partial<StoreInput>) => Promise<boolean>;
  deleteStore: (id: string) => Promise<boolean>;
  // categorie (nel codice «sezioni»)
  createSection: (input: SectionInput) => Promise<boolean>;
  updateSection: (id: string, input: SectionPatch) => Promise<boolean>;
  deleteSection: (id: string) => Promise<boolean>;
  /** Tutte le categorie nel nuovo ordine: subito in pagina, poi salvato. Un rifiuto rilegge. */
  reorderSections: (ids: string[]) => Promise<boolean>;
};

const DispensaContext = createContext<DispensaState | null>(null);

const unwrap = (error: unknown) => {
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message);
  }
  return 'Errore di rete';
};

function useDispensaState(client: ApiClient): DispensaState {
  const [groups, setGroups] = useState<DispensaGroup[]>([]);
  const [products, setProducts] = useState<DispensaProduct[]>([]);
  const [stores, setStores] = useState<DispensaStore[]>([]);
  const [sections, setSections] = useState<DispensaSection[]>([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Le riletture possono tornare in disordine: vale solo l'ultima chiesta.
  const latest = useRef(0);
  const returnFocus = useRef<ReturnFocus>(null);

  // `loading` vale solo per il primo caricamento: le riletture dopo una modifica lasciano
  // le schede al loro posto, col fuoco dov'era.
  const read = useCallback(async () => {
    const [g, p, s, t] = await Promise.all([
      client.GET('/api/dispensa/groups'),
      client.GET('/api/dispensa/products'),
      client.GET('/api/dispensa/stores'),
      client.GET('/api/dispensa/sections'),
    ]);
    const failed = g.error ?? p.error ?? s.error ?? t.error;
    if (failed) return { error: unwrap(failed) };
    return {
      groups: g.data ?? [],
      products: p.data ?? [],
      stores: s.data ?? [],
      sections: t.data ?? [],
    };
  }, [client]);

  const reload = useCallback(async () => {
    const mine = ++latest.current;
    setError(null);
    const result = await read().catch((e: unknown) => ({ error: unwrap(e) }));
    if (mine !== latest.current) return;
    setLoading(false);
    if ('error' in result) {
      setError(result.error);
      return;
    }
    setGroups(result.groups);
    setProducts(result.products);
    setStores(result.stores);
    setSections(result.sections);
    setLoaded(true);
  }, [read]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Ogni mutazione ricarica lo stato: la dispensa è piccola, la semplicità vince.
  // Ritorna se la modifica è andata.
  const run = useCallback(
    async (op: () => Promise<{ error?: unknown }>) => {
      try {
        const res = await op();
        if (res.error) {
          setError(unwrap(res.error));
          return false;
        }
      } catch (e) {
        setError(unwrap(e));
        return false;
      }
      await reload();
      return true;
    },
    [reload],
  );

  const saveProduct = useCallback(
    async (
      id: string | undefined,
      input: ProductInput,
      photo: Blob | null | undefined,
    ): Promise<SavedProduct> => {
      let productId: string;
      try {
        const res = id
          ? await client.PATCH('/api/dispensa/products/{id}', {
              params: { path: { id } },
              body: input,
            })
          : await client.POST('/api/dispensa/products', { body: input });
        if (res.error || !res.data) {
          setError(unwrap(res.error));
          return { result: 'failed', id: null };
        }
        productId = res.data.id;
      } catch (e) {
        setError(unwrap(e));
        return { result: 'failed', id: null };
      }
      let result: SaveResult = 'saved';
      if (photo !== undefined) {
        const url = `${apiBaseUrl}/api/dispensa/products/${productId}/image`;
        const sent = await fetch(
          url,
          photo
            ? { method: 'PUT', headers: { 'content-type': photo.type }, body: photo }
            : { method: 'DELETE' },
        ).then(
          (r) => r.ok,
          () => false,
        );
        if (!sent) result = 'photo-failed';
      }
      await reload();
      return { result, id: productId };
    },
    [client, reload],
  );

  // Le frecce rispondono subito; vale la risposta dell'ultimo riordino chiesto. Se il server
  // rifiuta (un'altra scheda ha cambiato le categorie) si rilegge l'elenco vero.
  const lastReorder = useRef(0);
  const reorderSections = useCallback(
    async (ids: string[]) => {
      const mine = ++lastReorder.current;
      setSections((list) =>
        ids.flatMap((id, position) => {
          const found = list.find((s) => s.id === id);
          return found ? [{ ...found, position }] : [];
        }),
      );
      try {
        const res = await client.PUT('/api/dispensa/sections/order', { body: { ids } });
        if (res.data && !res.error) {
          if (mine === lastReorder.current) setSections(res.data);
          return true;
        }
      } catch {
        // si rilegge sotto
      }
      await reload();
      return false;
    },
    [client, reload],
  );

  const saveGroup = useCallback(
    async (id: string | undefined, input: GroupInput): Promise<string | null> => {
      try {
        const res = id
          ? await client.PATCH('/api/dispensa/groups/{id}', {
              params: { path: { id } },
              body: input,
            })
          : await client.POST('/api/dispensa/groups', { body: input });
        if (res.error || !res.data) {
          setError(unwrap(res.error));
          return null;
        }
        await reload();
        return res.data.id;
      } catch (e) {
        setError(unwrap(e));
        return null;
      }
    },
    [client, reload],
  );

  return useMemo<DispensaState>(
    () => ({
      groups,
      products,
      stores,
      sections,
      loading,
      loaded,
      error,
      reload,
      returnFocus,
      saveGroup,
      updateGroup: (id, body) =>
        run(() => client.PATCH('/api/dispensa/groups/{id}', { params: { path: { id } }, body })),
      deleteGroup: (id) =>
        run(() => client.DELETE('/api/dispensa/groups/{id}', { params: { path: { id } } })),
      saveProduct,
      updateProduct: (id, body) =>
        run(() => client.PATCH('/api/dispensa/products/{id}', { params: { path: { id } }, body })),
      deleteProduct: (id) =>
        run(() => client.DELETE('/api/dispensa/products/{id}', { params: { path: { id } } })),
      addMovement: (productId, body) =>
        run(() =>
          client.POST('/api/dispensa/products/{productId}/movements', {
            params: { path: { productId } },
            body,
          }),
        ),
      createStore: (body) => run(() => client.POST('/api/dispensa/stores', { body })),
      updateStore: (id, body) =>
        run(() => client.PATCH('/api/dispensa/stores/{id}', { params: { path: { id } }, body })),
      deleteStore: (id) =>
        run(() => client.DELETE('/api/dispensa/stores/{id}', { params: { path: { id } } })),
      createSection: (body) => run(() => client.POST('/api/dispensa/sections', { body })),
      updateSection: (id, body) =>
        run(() => client.PATCH('/api/dispensa/sections/{id}', { params: { path: { id } }, body })),
      deleteSection: (id) =>
        run(() => client.DELETE('/api/dispensa/sections/{id}', { params: { path: { id } } })),
      reorderSections,
    }),
    [
      groups,
      products,
      stores,
      sections,
      loading,
      loaded,
      error,
      reload,
      run,
      client,
      saveGroup,
      saveProduct,
      reorderSections,
    ],
  );
}

/** Monta il client API (costruito una sola volta) e lo stato della dispensa. */
export function DispensaProvider({ children }: { children: ReactNode }) {
  const client = useMemo(() => makeApiClient(), []);
  const state = useDispensaState(client);
  return <DispensaContext.Provider value={state}>{children}</DispensaContext.Provider>;
}

export function useDispensa(): DispensaState {
  const ctx = useContext(DispensaContext);
  if (!ctx) throw new Error('useDispensa fuori da DispensaProvider');
  return ctx;
}

export type { DispensaGroup, DispensaProduct, DispensaSection, DispensaStore };
