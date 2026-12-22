// Schermo largo: da `md` di Tailwind (768 px) le tabelle delle Offerte, da `lg`
// (1024 px) quella dei Volantini, che ha più colonne; più stretto, le righe compatte.
import { useSyncExternalStore } from 'react';

const QUERIES = { md: '(min-width: 48rem)', lg: '(min-width: 64rem)' } as const;

const listen = (query: string) => (onChange: () => void) => {
  const mql = window.matchMedia(query);
  mql.addEventListener('change', onChange);
  return () => mql.removeEventListener('change', onChange);
};

// Fuori dal componente: la stessa funzione a ogni render, così non si riabbona.
const SUBSCRIBE = { md: listen(QUERIES.md), lg: listen(QUERIES.lg) };

/** Sul server vale largo: le offerte e i volantini arrivano comunque solo nel browser. */
export const useWide = (from: 'md' | 'lg' = 'md'): boolean =>
  useSyncExternalStore(
    SUBSCRIBE[from],
    () => window.matchMedia(QUERIES[from]).matches,
    () => true,
  );
