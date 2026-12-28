import { useCallback, useSyncExternalStore } from 'react';

import { type HistoryEntry, parseHistory, removeEntry, upsertEntry } from './entries.ts';

// Lo storico delle utilità, nel browser come le preferite (`usePinned`): pagina, finestra e
// altre schede leggono lo stesso stato. Quando ci sposteremo sul database basterà sostituire
// lettura e scrittura qui dentro.
const STORAGE_KEY = 'utilita:storico';
const NONE: HistoryEntry[] = [];
const listeners = new Set<() => void>();
let cached: { raw: string | null; value: Record<string, HistoryEntry[]> } = {
  raw: null,
  value: {},
};

function readAll(): Record<string, HistoryEntry[]> {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    /* storage non disponibile */
  }
  if (raw !== cached.raw) cached = { raw, value: parseHistory(raw) };
  return cached.value;
}

function writeAll(next: Record<string, HistoryEntry[]>) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    /* storage non disponibile o pieno: lo storico non resta, le utilità funzionano */
  }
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

/** Scrive (o aggiorna) una voce, in cima allo storico dell'utilità. */
export function saveEntry(slug: string, entry: HistoryEntry): void {
  const all = readAll();
  writeAll({ ...all, [slug]: upsertEntry(all[slug] ?? NONE, entry) });
}

export function useHistory(slug: string): {
  entries: HistoryEntry[];
  remove: (id: string) => void;
} {
  const entries = useSyncExternalStore(
    subscribe,
    () => readAll()[slug] ?? NONE,
    () => NONE,
  );
  const remove = useCallback(
    (id: string) => {
      const all = readAll();
      writeAll({ ...all, [slug]: removeEntry(all[slug] ?? NONE, id) });
    },
    [slug],
  );
  return { entries, remove };
}
