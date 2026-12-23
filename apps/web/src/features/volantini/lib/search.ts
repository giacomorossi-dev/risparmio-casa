// The search's state: one JSON answer from POST /api/volantini/search per
// preset, over the flyers already downloaded.
import type { PresetResult } from './presetScope.ts';

export type SearchPhase = 'idle' | 'running' | 'done' | 'failed';

export interface SearchState {
  phase: SearchPhase;
  /** For each preset, the downloaded flyers searched, with the products they matched. */
  results: PresetResult[];
  /** Why the search failed. */
  error: string | null;
}

export const IDLE: SearchState = { phase: 'idle', results: [], error: null };

/**
 * A search begins. One that repeats by itself keeps the previous flyers (so
 * the rows stay on screen) but is 'running' like any other: the page shows the
 * spinner and Cerca is disabled until the new answer replaces them.
 */
export const started = (prev: SearchState, repeat: boolean): SearchState =>
  repeat ? { ...prev, phase: 'running', error: null } : { ...IDLE, phase: 'running' };

export const finished = (results: PresetResult[]): SearchState => ({
  phase: 'done',
  results,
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
