import { Button } from '@rc/ui/components/button';
import { Input } from '@rc/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@rc/ui/components/select';
import { createFileRoute } from '@tanstack/react-router';
import { Pin, Search, SearchX } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { appBySlug } from '../../apps.ts';
import { Hero } from '../../components/Hero.tsx';
import { SECTIONS, searchTools, TOOLS } from '../../features/utilita/catalog.tsx';
import { ToolCard } from '../../features/utilita/components/ToolCard.tsx';
import {
  DEFAULT_FILTERS,
  filterTools,
  type ToolFilters,
  useToolFilters,
} from '../../features/utilita/toolFilters.ts';
import { usePinned } from '../../features/utilita/usePinned.ts';
import { EmptyState } from '../../features/volantini/components/EmptyState.tsx';

export const Route = createFileRoute('/utilita/')({
  head: () => ({
    meta: [{ title: 'Utilità · Risparmio Casa' }],
  }),
  component: UtilitaIndex,
});

const SECTION_ITEMS = [
  { value: 'tutte', label: 'Tutti' },
  ...SECTIONS.map((s) => ({ value: s.id, label: s.label })),
];
const SHOW_ITEMS = [
  { value: 'tutte', label: 'Tutte' },
  { value: 'preferite', label: 'Preferite' },
];
/** Dove va il fuoco quando la scheda tolta era l'ultima: il pulsante dello stato vuoto. */
const EMPTY_ACTION = '';

function FilterMenu({
  label,
  items,
  value,
  onValue,
}: {
  label: string;
  items: { value: string; label: string }[];
  value: string;
  onValue: (value: string) => void;
}) {
  return (
    <Select items={items} value={value} onValueChange={(v) => v && onValue(v)}>
      <SelectTrigger aria-label={label}>
        <span aria-hidden className="text-muted-foreground">
          {label}:
        </span>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function UtilitaIndex() {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useToolFilters();
  const { isPinned, toggle } = usePinned();
  const results = useMemo(() => searchTools(query), [query]);
  const shown = filterTools(results, filters, isPinned);
  const noFavorites = filters.show === 'preferite' && !TOOLS.some((tool) => isPinned(tool.slug));

  // Con «Preferite», togliere una puntina toglie la scheda: il fuoco va sulla puntina
  // della scheda dopo (o prima), e se non ne restano sul pulsante dello stato vuoto.
  const page = useRef<HTMLDivElement>(null);
  const focusAfter = useRef<string | null>(null);
  useEffect(() => {
    const target = focusAfter.current;
    if (target === null) return;
    focusAfter.current = null;
    const selector = target === EMPTY_ACTION ? '[data-empty-action]' : `[data-pin="${target}"]`;
    page.current?.querySelector<HTMLElement>(selector)?.focus();
  });
  const togglePin = (slug: string) => {
    if (filters.show === 'preferite' && isPinned(slug)) {
      const i = shown.findIndex((tool) => tool.slug === slug);
      focusAfter.current = (shown[i + 1] ?? shown[i - 1])?.slug ?? EMPTY_ACTION;
    }
    toggle(slug);
  };
  const update = (change: Partial<ToolFilters>) => setFilters({ ...filters, ...change });

  return (
    <div ref={page} className="space-y-12">
      <Hero
        icon={appBySlug('utilita').mascot}
        title={t('subapps.utilita.title')}
        subtitle={t('subapps.utilita.description')}
      />

      <p className="text-muted-foreground -mt-8 max-w-xl text-sm">
        Le trovi anche su ogni pagina, dal pulsante «Utilità» in alto: si aprono in una finestra che
        puoi spostare, senza lasciare quello che stai guardando.
      </p>

      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:max-w-sm sm:flex-1">
            <Search
              className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.currentTarget.value)}
              placeholder="Cerca: iva, sconto, forno, bolletta…"
              className="pl-9"
              aria-label="Cerca un'utilità"
            />
          </div>
          <FilterMenu
            label="Gruppo"
            items={SECTION_ITEMS}
            value={filters.section}
            onValue={(v) => update({ section: v as ToolFilters['section'] })}
          />
          <FilterMenu
            label="Mostra"
            items={SHOW_ITEMS}
            value={filters.show}
            onValue={(v) => update({ show: v as ToolFilters['show'] })}
          />
          <p
            aria-live="polite"
            className="text-muted-foreground ml-auto text-sm whitespace-nowrap tabular-nums"
          >
            {shown.length} utilità
          </p>
        </div>

        {shown.length > 0 ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {shown.map((tool) => (
              <ToolCard
                key={tool.slug}
                tool={tool}
                pinned={isPinned(tool.slug)}
                onTogglePin={() => togglePin(tool.slug)}
              />
            ))}
          </div>
        ) : noFavorites ? (
          <EmptyState
            icon={Pin}
            title="Nessuna preferita"
            actions={
              <Button data-empty-action variant="outline" onClick={() => update({ show: 'tutte' })}>
                Mostra tutte
              </Button>
            }
          >
            Tocca la puntina di un’utilità per averla qui e in cima alla finestra Utilità.
          </EmptyState>
        ) : (
          <EmptyState
            icon={SearchX}
            title="Nessuna utilità con questi filtri"
            actions={
              <Button
                data-empty-action
                variant="outline"
                onClick={() => {
                  setQuery('');
                  setFilters(DEFAULT_FILTERS);
                }}
              >
                Togli i filtri
              </Button>
            }
          >
            {query.trim()
              ? `Niente per «${query.trim()}»: prova un’altra parola o togli i filtri.`
              : 'Prova a cambiare gruppo o a mostrare tutte le utilità.'}
          </EmptyState>
        )}
      </div>
    </div>
  );
}
