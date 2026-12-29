// Le insegne dei Volantini come negozi in cui si compra: solo le catene coi loro punti
// vendita, non le marche (Barilla, Garnier). Lette una volta; senza elenco (non ancora
// costruito, o l'API non risponde) resta il negozio scritto a mano.
import { useEffect, useMemo, useState } from 'react';

import { makeApiClient } from '../../../lib/api.ts';
import type { StoreOption } from './stores.ts';

export function useRetailers(): StoreOption[] {
  const client = useMemo(() => makeApiClient(), []);
  const [retailers, setRetailers] = useState<StoreOption[]>([]);
  useEffect(() => {
    let alive = true;
    client
      .GET('/api/volantini/retailers')
      .then(({ data }) => {
        if (!alive || !data) return;
        setRetailers(
          data
            .filter((r) => r.kind !== 'brand')
            .map((r) => ({ name: r.name, retailerSlug: r.slug, imageUrl: r.imageUrl })),
        );
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [client]);
  return retailers;
}
