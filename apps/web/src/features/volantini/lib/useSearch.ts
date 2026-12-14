import type { ApiClient } from '@rc/api-client';
import type { Flyer, Place, ProductQuery } from '@rc/dc/model';
import { useRef, useState } from 'react';

import { failed, finished, IDLE, type SearchState, started } from './search.ts';

export interface SearchRequest {
  place: Place;
  retailers: Flyer[];
  products: ProductQuery[];
}

const UNREACHABLE = 'la connessione con il server si è interrotta: è ancora acceso?';

/**
 * One search at a time over the downloaded flyers (POST /api/volantini/search).
 * Only the latest request may change the state: a new search or a reset makes
 * an older answer, arriving late, count for nothing.
 */
export function useSearch(client: ApiClient) {
  const [state, setState] = useState<SearchState>(IDLE);
  /** Changes with every new search and every reset, not when a search repeats by itself. */
  const [id, setId] = useState(0);
  const sequence = useRef(0);
  // The state of the latest search, for a repeat to keep it on screen.
  const latest = useRef<SearchState>(IDLE);

  const set = (next: SearchState) => {
    latest.current = next;
    setState(next);
  };

  const start = async (request: SearchRequest, opts: { repeat?: boolean } = {}) => {
    const repeat = opts.repeat ?? false;
    const mine = ++sequence.current;
    set(started(latest.current, repeat));
    if (!repeat) setId((n) => n + 1);
    // The typed client takes plain objects.
    const body = {
      place: { ...request.place },
      retailers: request.retailers.map((r) => ({ ...r })),
      products: request.products.map((p) => ({ ...p })),
    };
    let next: SearchState;
    try {
      const { data, response } = await client.POST('/api/volantini/search', { body });
      next =
        response.ok && data
          ? finished(data)
          : failed(latest.current, `il server ha risposto ${response.status}`);
    } catch {
      next = failed(latest.current, UNREACHABLE);
    }
    if (mine === sequence.current) set(next);
  };

  /** Forgets the search, e.g. when the preset or the place changes. */
  const reset = () => {
    sequence.current += 1;
    set(IDLE);
    setId((n) => n + 1);
  };

  return { ...state, id, start, reset };
}
