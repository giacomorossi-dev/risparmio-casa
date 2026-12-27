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
import type { DispensaOption, DispensaProduct, DispensaStore, DispensaTag } from './stock.ts';

type ProductInput = Schemas['DispensaProductInput'];
type OptionInput = Schemas['DispensaOptionInput'];
type MovementInput = Schemas['DispensaMovementInput'];
type StoreInput = Schemas['DispensaStoreInput'];
type TagInput = Schemas['DispensaTagInput'];

/** Com'è andato il salvataggio di un prodotto con la sua foto. */
export type SaveResult = 'saved' | 'photo-failed' | 'failed';

type DispensaState = {
  products: DispensaProduct[];
  stores: DispensaStore[];
  tags: DispensaTag[];
  loading: boolean;
  /** Almeno una lettura riuscita: senza, un elenco vuoto non vuol dire dispensa vuota. */
  loaded: boolean;
  error: string | null;
  reload: () => Promise<void>;
  // prodotti
  /**
   * Crea (`id` assente) o modifica il prodotto, poi la foto: `Blob` la mette, `null` la
   * toglie, `undefined` la lascia. Una sola rilettura alla fine.
   */
  saveProduct: (
    id: string | undefined,
    input: ProductInput,
    photo: Blob | null | undefined,
  ) => Promise<SaveResult>;
  updateProduct: (id: string, input: Partial<ProductInput>) => Promise<boolean>;
  deleteProduct: (id: string) => Promise<boolean>;
  // opzioni
  addOption: (productId: string, input: OptionInput) => Promise<boolean>;
  updateOption: (
    productId: string,
    optionId: string,
    input: Partial<OptionInput>,
  ) => Promise<boolean>;
  deleteOption: (productId: string, optionId: string) => Promise<boolean>;
  // movimenti
  addMovement: (productId: string, input: MovementInput) => Promise<boolean>;
  // negozi
  createStore: (input: StoreInput) => Promise<boolean>;
  updateStore: (id: string, input: Partial<StoreInput>) => Promise<boolean>;
  deleteStore: (id: string) => Promise<boolean>;
  // tag
  createTag: (input: TagInput) => Promise<boolean>;
  updateTag: (id: string, input: Partial<TagInput>) => Promise<boolean>;
  deleteTag: (id: string) => Promise<boolean>;
};

const DispensaContext = createContext<DispensaState | null>(null);

const unwrap = (error: unknown) => {
  if (error && typeof error === 'object' && 'message' in error) {
    return String((error as { message: unknown }).message);
  }
  return 'Errore di rete';
};

function useDispensaState(client: ApiClient): DispensaState {
  const [products, setProducts] = useState<DispensaProduct[]>([]);
  const [stores, setStores] = useState<DispensaStore[]>([]);
  const [tags, setTags] = useState<DispensaTag[]>([]);
  const [loading, setLoading] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Le riletture possono tornare in disordine: vale solo l'ultima chiesta.
  const latest = useRef(0);

  // `loading` vale solo per il primo caricamento: le riletture dopo una modifica lasciano
  // le schede al loro posto, col fuoco dov'era.
  const read = useCallback(async () => {
    const [p, s, t] = await Promise.all([
      client.GET('/api/dispensa/products'),
      client.GET('/api/dispensa/stores'),
      client.GET('/api/dispensa/tags'),
    ]);
    if (p.error || s.error || t.error) return { error: unwrap(p.error ?? s.error ?? t.error) };
    return { products: p.data ?? [], stores: s.data ?? [], tags: t.data ?? [] };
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
    setProducts(result.products);
    setStores(result.stores);
    setTags(result.tags);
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
    ): Promise<SaveResult> => {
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
          return 'failed';
        }
        productId = res.data.id;
      } catch (e) {
        setError(unwrap(e));
        return 'failed';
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
      return result;
    },
    [client, reload],
  );

  return useMemo<DispensaState>(
    () => ({
      products,
      stores,
      tags,
      loading,
      loaded,
      error,
      reload,
      saveProduct,
      updateProduct: (id, body) =>
        run(() => client.PATCH('/api/dispensa/products/{id}', { params: { path: { id } }, body })),
      deleteProduct: (id) =>
        run(() => client.DELETE('/api/dispensa/products/{id}', { params: { path: { id } } })),
      addOption: (productId, body) =>
        run(() =>
          client.POST('/api/dispensa/products/{productId}/options', {
            params: { path: { productId } },
            body,
          }),
        ),
      updateOption: (productId, optionId, body) =>
        run(() =>
          client.PATCH('/api/dispensa/products/{productId}/options/{optionId}', {
            params: { path: { productId, optionId } },
            body,
          }),
        ),
      deleteOption: (productId, optionId) =>
        run(() =>
          client.DELETE('/api/dispensa/products/{productId}/options/{optionId}', {
            params: { path: { productId, optionId } },
          }),
        ),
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
      createTag: (body) => run(() => client.POST('/api/dispensa/tags', { body })),
      updateTag: (id, body) =>
        run(() => client.PATCH('/api/dispensa/tags/{id}', { params: { path: { id } }, body })),
      deleteTag: (id) =>
        run(() => client.DELETE('/api/dispensa/tags/{id}', { params: { path: { id } } })),
    }),
    [products, stores, tags, loading, loaded, error, reload, run, client, saveProduct],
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

export type { DispensaOption, DispensaProduct, DispensaStore, DispensaTag };
