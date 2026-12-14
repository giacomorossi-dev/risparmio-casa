// The search's state: one JSON answer from POST /api/volantini/search over the
// flyers already downloaded.
import type { Flyer, SearchResult } from '@rc/dc/model';

export type SearchPhase = 'idle' | 'running' | 'done' | 'failed';

export interface SearchState {
  phase: SearchPhase;
  /** The downloaded flyers searched, with the products they matched (possibly none). */
  flyers: Flyer[];
  /** Flyers of the chosen retailers that are not downloaded yet. */
  notDownloaded: number;
  /** Why the search failed. */
  error: string | null;
}

export const IDLE: SearchState = { phase: 'idle', flyers: [], notDownloaded: 0, error: null };

/**
 * A search begins. One that repeats by itself keeps the previous flyers (so
 * the rows stay on screen) but is 'running' like any other: the page shows the
 * spinner and Cerca is disabled until the new answer replaces them.
 */
export const started = (prev: SearchState, repeat: boolean): SearchState =>
  repeat ? { ...prev, phase: 'running', error: null } : { ...IDLE, phase: 'running' };

export const finished = ({ flyers, notDownloaded }: SearchResult): SearchState => ({
  phase: 'done',
  flyers,
  notDownloaded,
  error: null,
});

/** A failed repeat keeps the old results visible under the error. */
export const failed = (prev: SearchState, error: string): SearchState => ({
  ...prev,
  phase: 'failed',
  error,
});

/**
 * Whether a finished search must run again: the downloaded flyers changed
 * since it started (also while it was running). First loads, unchanged flyers
 * and failed searches never repeat.
 */
export const shouldRepeat = (
  phase: SearchPhase,
  keyAtStart: string | null,
  currentKey: string | null,
): boolean =>
  phase === 'done' && keyAtStart !== null && currentKey !== null && keyAtStart !== currentKey;
