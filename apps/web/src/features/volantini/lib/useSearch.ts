import type { ApiClient } from '@rc/api-client';
import type { Flyer, Place, ProductQuery } from '@rc/dc/model';
import { useRef, useState } from 'react';

import type { PresetResult } from './presetScope.ts';
import { failed, finished, IDLE, type SearchState, started } from './search.ts';

export interface SearchRequest {
  place: Place;
  retailers: Flyer[];
  products: ProductQuery[];
}

/** The search of one preset: its retailers and its products. */
export type PresetSearchRequest = SearchRequest & { presetId: string };

const UNREACHABLE = 'la connessione con il server si è interrotta: è ancora acceso?';

/**
 * One search at a time over the downloaded flyers: one POST /api/volantini/search
 * per preset, all together; one that fails makes the search fail.
 * Only the latest request may change the state: a new search or a reset makes
 * an older answer, arriving late, count for nothing.
 */
/** The answer of one preset's search, or the status of a wrong answer. */
async function searchOne(
  client: ApiClient,
  { presetId, place, retailers, products }: PresetSearchRequest,
): Promise<PresetResult | number> {
  // The typed client takes plain objects.
  const body = {
    place: { ...place },
    retailers: retailers.map((r) => ({ ...r })),
    products: products.map((p) => ({ ...p })),
  };
  const { data, response } = await client.POST('/api/volantini/search', { body });
  return response.ok && data ? { presetId, flyers: data.flyers } : response.status;
}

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

  const start = async (
    requests: readonly PresetSearchRequest[],
    opts: { repeat?: boolean } = {},
  ) => {
    const repeat = opts.repeat ?? false;
    const mine = ++sequence.current;
    set(started(latest.current, repeat));
    if (!repeat) setId((n) => n + 1);
    let next: SearchState;
    try {
      const answers = await Promise.all(requests.map((r) => searchOne(client, r)));
      const wrong = answers.find((a) => typeof a === 'number');
      next =
        wrong === undefined
          ? finished(answers.filter((a) => typeof a !== 'number'))
          : failed(latest.current, `il server ha risposto ${wrong}`);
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
