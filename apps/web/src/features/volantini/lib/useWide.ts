// Schermo largo (da `md` di Tailwind, 768 px): la tabella; più stretto, le righe compatte.
import { useSyncExternalStore } from 'react';

const QUERY = '(min-width: 48rem)';

const subscribe = (onChange: () => void) => {
  const mql = window.matchMedia(QUERY);
  mql.addEventListener('change', onChange);
  return () => mql.removeEventListener('change', onChange);
};

/** Sul server vale largo: le offerte arrivano comunque solo nel browser. */
export const useWide = (): boolean =>
  useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => true,
  );
