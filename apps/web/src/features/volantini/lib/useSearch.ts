import type { ScrapeRequest } from '@rc/dc/model';
import { useEffect, useRef, useState } from 'react';

import { cancelSearch, searchUrl } from './api.ts';
import { applyLine, IDLE, lineSplitter, type SearchState, started } from './search.ts';

const newId = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

/** Hands over the NDJSON lines as they arrive; returns what's left at the end. */
async function readLines(
  body: ReadableStream<Uint8Array>,
  onLines: (lines: string[]) => void,
): Promise<string[]> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  const lines = lineSplitter();
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return lines.end();
    const read = lines.push(decoder.decode(value, { stream: true }));
    if (read.length) onLines(read);
  }
}

/**
 * One search at a time, streamed from POST /api/volantini/search. A new
 * search, a reset or leaving the page cancels the previous one: its late lines
 * are ignored and the server stops reading flyers from dc.
 */
export function useSearch() {
  const [state, setState] = useState<SearchState>(IDLE);
  /** Changes with every new search or reset: views key their filters on it. */
  const [id, setId] = useState(0);
  const current = useRef<{ controller: AbortController; id: string } | null>(null);

  const stop = () => {
    if (!current.current) return;
    current.current.controller.abort();
    cancelSearch(current.current.id);
    current.current = null;
  };

  // biome-ignore lint/correctness/useExhaustiveDependencies: stop only reads the ref, so one listener for the hook's lifetime
  useEffect(() => {
    window.addEventListener('pagehide', stop);
    return () => {
      window.removeEventListener('pagehide', stop);
      stop();
    };
  }, []);

  const start = async (request: ScrapeRequest) => {
    stop();
    const mine = { controller: new AbortController(), id: newId() };
    current.current = mine;
    // Only the latest search may change the state.
    const update = (next: (s: SearchState) => SearchState) => {
      if (current.current === mine) setState(next);
    };
    setState(started());
    setId((n) => n + 1);
    try {
      const res = await fetch(searchUrl(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...request, searchId: mine.id }),
        signal: mine.controller.signal,
      });
      if (!res.ok || !res.body) {
        update((s) => ({
          ...s,
          phase: 'failed',
          errors: [...s.errors, `il server ha risposto ${res.status}`],
        }));
        return;
      }
      const rest = await readLines(res.body, (read) => update((s) => read.reduce(applyLine, s)));
      update((s) => ({ ...rest.reduce(applyLine, s), phase: 'done' }));
    } catch {
      if (mine.controller.signal.aborted) return;
      update((s) => ({
        ...s,
        phase: 'failed',
        errors: [...s.errors, 'la connessione con il server si è interrotta: è ancora acceso?'],
      }));
    } finally {
      if (current.current === mine) current.current = null;
    }
  };

  /** Stops the running search, keeping what it found so far. */
  const cancel = () => {
    stop();
    setState((s) => (s.phase === 'running' ? { ...s, phase: 'cancelled' } : s));
  };

  /** Forgets the search, e.g. when the preset or the place changes. */
  const reset = () => {
    stop();
    setState(IDLE);
    setId((n) => n + 1);
  };

  return { ...state, id, start, cancel, reset };
}
