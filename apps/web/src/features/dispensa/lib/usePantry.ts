// La dispensa vista da Volantini: le voci, le loro varianti e i collegamenti dai prodotti
// dei preset.
// Fuori dal DispensaProvider; si rilegge quando la scheda del browser torna in vista
// (la Dispensa può essere cambiata in un'altra scheda).
import type { Schemas } from '@rc/api-client';
import { useEffect, useMemo, useRef, useState } from 'react';

import { makeApiClient } from '../../../lib/api.ts';
import type { Pantry } from './pantry.ts';

export type PantryProduct = Schemas['DispensaProduct'];
export type PantryGroup = Schemas['DispensaGroup'];

export function usePantry() {
  const client = useMemo(() => makeApiClient(), []);
  const [pantry, setPantry] = useState<Pantry<PantryGroup, PantryProduct> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reread = useRef<() => void>(() => {});
  useEffect(() => {
    let live = true;
    // Vale solo l'ultima lettura chiesta.
    let latest = 0;
    const read = () => {
      const mine = ++latest;
      Promise.all([
        client.GET('/api/dispensa/groups'),
        client.GET('/api/dispensa/products'),
        client.GET('/api/dispensa/links'),
      ])
        .then(([groups, products, links]) => {
          if (!live || mine !== latest) return;
          if (groups.data && products.data && links.data) {
            setPantry({ groups: groups.data, products: products.data, links: links.data });
            setError(null);
          } else setError('La dispensa non risponde.');
        })
        .catch(() => live && mine === latest && setError('La dispensa non risponde.'));
    };
    read();
    reread.current = read;
    const onVisible = () => document.visibilityState === 'visible' && read();
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      live = false;
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [client]);
  /** Rilegge voci, varianti e collegamenti (per esempio dopo un carico rifiutato). */
  const reload = () => reread.current();
  return { pantry, error, client, reload };
}
