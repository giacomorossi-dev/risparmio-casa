// Come si guardano le Offerte (raggruppamento e ordinamento): si ricorda nel
// browser, in localStorage. Come per `usePinned`, questo è l'unico punto da
// cambiare per spostarlo sul database.

import { useCallback, useEffect, useState } from 'react';

import type { Grouping, SortKey } from './offerTable.ts';

export interface OfferView {
  grouping: Grouping;
  sort: SortKey;
}

const STORAGE_KEY = 'rc:volantini:offerte';
const GROUPINGS: readonly Grouping[] = ['ricerca', 'negozio', 'categoria'];
const SORTS: readonly SortKey[] = ['prezzo', 'unitario', 'nome'];

export const DEFAULT_VIEW: OfferView = { grouping: 'ricerca', sort: 'prezzo' };

const oneOf = <T extends string>(values: readonly T[], v: unknown, fallback: T): T =>
  values.find((x) => x === v) ?? fallback;

/** Un valore rovinato, o scritto da una versione che aveva altre scelte, vale quello di partenza. */
export function parseOfferView(raw: string | null): OfferView {
  let saved: unknown = null;
  try {
    saved = raw === null ? null : JSON.parse(raw);
  } catch {
    return DEFAULT_VIEW;
  }
  if (typeof saved !== 'object' || saved === null || Array.isArray(saved)) return DEFAULT_VIEW;
  const { grouping, sort } = saved as Record<string, unknown>;
  return {
    grouping: oneOf(GROUPINGS, grouping, DEFAULT_VIEW.grouping),
    sort: oneOf(SORTS, sort, DEFAULT_VIEW.sort),
  };
}

export function useOfferView(): [OfferView, (next: OfferView) => void] {
  const [view, setView] = useState(DEFAULT_VIEW);

  // Dopo il primo disegno: sul server non c'è localStorage. Le offerte arrivano
  // comunque dopo la ricerca, quindi non si vede il passaggio.
  useEffect(() => {
    try {
      setView(parseOfferView(window.localStorage.getItem(STORAGE_KEY)));
    } catch {
      /* storage non disponibile: resta quello di partenza */
    }
  }, []);

  const save = useCallback((next: OfferView) => {
    setView(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* storage non disponibile: vale fino a quando la pagina resta aperta */
    }
  }, []);

  return [view, save];
}
