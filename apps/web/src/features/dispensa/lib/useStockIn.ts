// Il carico degli acquisti di una spesa nella dispensa, con le voci e i collegamenti
// letti da `usePantry`. Fuori dal DispensaProvider: lo usa la Lista della spesa.
import type { Schemas } from '@rc/api-client';

import type { StoreRef } from './stores.ts';
import { usePantry } from './usePantry.ts';

type Item = Schemas['DispensaStockInInput']['items'][number];

export function useStockIn() {
  const { pantry: data, error, client, reload } = usePantry();

  /**
   * Il carico; `id` lo stesso a ogni tentativo, `store` l'insegna dello scontrino. Ritorna le
   * voci cambiate, o l'errore.
   */
  const submit = async (
    id: string,
    items: Item[],
    store?: StoreRef,
  ): Promise<{ updated: number } | { error: string }> => {
    try {
      const { data: result } = await client.POST('/api/dispensa/stock-in', {
        body: { id, items, ...(store && { store }) },
      });
      return result ?? { error: 'Non messo in dispensa: riprova.' };
    } catch {
      return { error: 'Non messo in dispensa: la dispensa non risponde.' };
    }
  };

  return { data, error, submit, reload };
}
