// Filtri della pagina Utilità (gruppo e preferite): si ricordano nel browser, in
// localStorage. Come per `usePinned`, questo è l'unico punto da cambiare per
// spostarli sul database.

import { useCallback, useEffect, useState } from 'react';

import { SECTIONS, type Tool, type ToolSection } from './catalog.tsx';

export interface ToolFilters {
  section: ToolSection | 'tutte';
  show: 'tutte' | 'preferite';
}

const STORAGE_KEY = 'utilita:filtri';

export const DEFAULT_FILTERS: ToolFilters = { section: 'tutte', show: 'tutte' };

const sectionOf = (v: unknown): ToolFilters['section'] =>
  SECTIONS.find((s) => s.id === v)?.id ?? 'tutte';

/** Un valore rovinato, o scritto da una versione che aveva altre scelte, vale quello di partenza. */
export function parseToolFilters(raw: string | null): ToolFilters {
  let saved: unknown = null;
  try {
    saved = raw === null ? null : JSON.parse(raw);
  } catch {
    return DEFAULT_FILTERS;
  }
  if (typeof saved !== 'object' || saved === null || Array.isArray(saved)) return DEFAULT_FILTERS;
  const { section, show } = saved as Record<string, unknown>;
  return { section: sectionOf(section), show: show === 'preferite' ? 'preferite' : 'tutte' };
}

/** Le utilità che passano i filtri, nell'ordine in cui arrivano (la ricerca o il catalogo). */
export function filterTools(
  tools: readonly Tool[],
  filters: ToolFilters,
  isPinned: (slug: string) => boolean,
): Tool[] {
  return tools.filter(
    (t) =>
      (filters.section === 'tutte' || t.section === filters.section) &&
      (filters.show === 'tutte' || isPinned(t.slug)),
  );
}

export function useToolFilters(): [ToolFilters, (next: ToolFilters) => void] {
  const [filters, setFilters] = useState(DEFAULT_FILTERS);

  // Dopo il primo disegno: sul server non c'è localStorage.
  useEffect(() => {
    try {
      setFilters(parseToolFilters(window.localStorage.getItem(STORAGE_KEY)));
    } catch {
      /* storage non disponibile: restano quelli di partenza */
    }
  }, []);

  const save = useCallback((next: ToolFilters) => {
    setFilters(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      /* storage non disponibile: valgono finché la pagina resta aperta */
    }
  }, []);

  return [filters, save];
}
