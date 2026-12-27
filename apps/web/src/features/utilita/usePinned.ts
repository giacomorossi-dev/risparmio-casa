import { useCallback, useSyncExternalStore } from 'react';

// Utilità "fissate" (preferite). Salvate in localStorage, lette da tutte le parti della
// pagina (pagina Utilità e finestra Utilità) da uno stato solo, e aggiornate anche
// quando cambiano in un'altra scheda. Quando ci sposteremo sul database basterà
// sostituire lettura e scrittura qui dentro (unico punto di contatto con lo storage).
const STORAGE_KEY = 'utilita:pinned';
const EMPTY: string[] = [];
const listeners = new Set<() => void>();
let cached: { raw: string | null; value: string[] } = { raw: null, value: EMPTY };

function read(): string[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    /* storage non disponibile */
  }
  if (raw === cached.raw) return cached.value;
  let value = EMPTY;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) value = parsed.filter((x): x is string => typeof x === 'string');
  } catch {
    /* valore rovinato: niente preferite */
  }
  cached = { raw, value };
  return value;
}

function notify() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

export function usePinned() {
  const pinned = useSyncExternalStore(subscribe, read, () => EMPTY);

  const toggle = useCallback((slug: string) => {
    const current = read();
    const next = current.includes(slug) ? current.filter((s) => s !== slug) : [...current, slug];
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* storage non disponibile */
    }
    notify();
  }, []);

  const isPinned = useCallback((slug: string) => pinned.includes(slug), [pinned]);

  return { pinned, isPinned, toggle };
}
