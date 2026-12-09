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

import { makeApiClient } from '../../../lib/api.ts';
import type { DispensaOption, DispensaProduct, DispensaStore, DispensaTag } from './stock.ts';

type ProductInput = Schemas['DispensaProductInput'];
type OptionInput = Schemas['DispensaOptionInput'];
type MovementInput = Schemas['DispensaMovementInput'];
type StoreInput = Schemas['DispensaStoreInput'];
type TagInput = Schemas['DispensaTagInput'];

type DispensaState = {
  products: DispensaProduct[];
  stores: DispensaStore[];
  tags: DispensaTag[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  // prodotti
  createProduct: (input: ProductInput) => Promise<void>;
  updateProduct: (id: string, input: Partial<ProductInput>) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  // opzioni
  addOption: (productId: string, input: OptionInput) => Promise<void>;
  updateOption: (productId: string, optionId: string, input: Partial<OptionInput>) => Promise<void>;
  deleteOption: (productId: string, optionId: string) => Promise<void>;
  // movimenti
  addMovement: (productId: string, input: MovementInput) => Promise<void>;
  // negozi
  createStore: (input: StoreInput) => Promise<void>;
  updateStore: (id: string, input: Partial<StoreInput>) => Promise<void>;
  deleteStore: (id: string) => Promise<void>;
  // tag
  createTag: (input: TagInput) => Promise<void>;
  updateTag: (id: string, input: Partial<TagInput>) => Promise<void>;
  deleteTag: (id: string) => Promise<void>;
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
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [p, s, t] = await Promise.all([
        client.GET('/api/dispensa/products'),
        client.GET('/api/dispensa/stores'),
        client.GET('/api/dispensa/tags'),
      ]);
      if (p.error || s.error || t.error) {
        setError(unwrap(p.error ?? s.error ?? t.error));
        return;
      }
      setProducts(p.data ?? []);
      setStores(s.data ?? []);
      setTags(t.data ?? []);
    } catch (e) {
      setError(unwrap(e));
    } finally {
      setLoading(false);
    }
  }, [client]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Ogni mutazione ricarica lo stato: la dispensa è piccola, la semplicità vince.
  const run = useCallback(
    async (op: () => Promise<{ error?: unknown }>) => {
      const res = await op();
      if (res.error) {
        setError(unwrap(res.error));
        return;
      }
      await reload();
    },
    [reload],
  );

  return useMemo<DispensaState>(
    () => ({
      products,
      stores,
      tags,
      loading,
      error,
      reload,
      createProduct: (body) => run(() => client.POST('/api/dispensa/products', { body })),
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
    [products, stores, tags, loading, error, reload, run, client],
  );
}

/**
 * Monta il client API (token via `getToken`) e lo stato della dispensa. Il client
 * è costruito una sola volta: `getToken` è letto da una ref, così cambi d'identità
 * della callback non rigenerano il client né ricaricano i dati.
 */
export function DispensaProvider({
  getToken,
  children,
}: {
  getToken: () => Promise<string | null | undefined>;
  children: ReactNode;
}) {
  const tokenRef = useRef(getToken);
  tokenRef.current = getToken;
  const client = useMemo(() => makeApiClient(() => tokenRef.current()), []);
  const state = useDispensaState(client);
  return <DispensaContext.Provider value={state}>{children}</DispensaContext.Provider>;
}

export function useDispensa(): DispensaState {
  const ctx = useContext(DispensaContext);
  if (!ctx) throw new Error('useDispensa fuori da DispensaProvider');
  return ctx;
}

export type { DispensaOption, DispensaProduct, DispensaStore, DispensaTag };
