// La dispensa vista da Volantini: le voci e i collegamenti, letti una volta, e il carico
// degli acquisti di una spesa. Fuori dal DispensaProvider: lo usa la Lista della spesa.
import type { Schemas } from '@rc/api-client';
import { useEffect, useMemo, useState } from 'react';

import { makeApiClient } from '../../../lib/api.ts';
import type { Link } from './stockIn.ts';

type Product = Schemas['DispensaProduct'];
type Item = Schemas['DispensaStockInInput']['items'][number];

export function useStockIn() {
  const client = useMemo(() => makeApiClient(), []);
  const [data, setData] = useState<{ products: Product[]; links: Link[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    Promise.all([client.GET('/api/dispensa/products'), client.GET('/api/dispensa/links')])
      .then(([products, links]) => {
        if (!live) return;
        if (products.data && links.data) setData({ products: products.data, links: links.data });
        else setError('La dispensa non risponde.');
      })
      .catch(() => live && setError('La dispensa non risponde.'));
    return () => {
      live = false;
    };
  }, [client]);

  /** Il carico; `id` lo stesso a ogni tentativo. Ritorna le voci cambiate, o l'errore. */
  const submit = async (
    id: string,
    items: Item[],
  ): Promise<{ updated: number } | { error: string }> => {
    try {
      const { data: result } = await client.POST('/api/dispensa/stock-in', {
        body: { id, items },
      });
      return result ?? { error: 'Non messo in dispensa: riprova.' };
    } catch {
      return { error: 'Non messo in dispensa: la dispensa non risponde.' };
    }
  };

  return { data, error, submit };
}
