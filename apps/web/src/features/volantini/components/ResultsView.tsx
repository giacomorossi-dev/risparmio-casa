// The results page: the active preset, then what the search found and how
// the search is going.

import { placeKey, type RowData } from '@rc/dc/model';
import { Button, buttonVariants } from '@rc/ui/components/button';
import { Card, CardContent, CardHeader, CardTitle } from '@rc/ui/components/card';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from '@rc/ui/components/empty';
import { Spinner } from '@rc/ui/components/spinner';
import { Link } from '@tanstack/react-router';
import { ListChecks, Plus, TriangleAlert } from 'lucide-react';
import { useId, useMemo, useState } from 'react';
import { onlyFlyers, type ResultFilter, resultGroups } from '../lib/results.ts';
import type { SearchState } from '../lib/search.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { FlyersPanel } from './FlyersPanel.tsx';
import { PresetSummary } from './PresetSummary.tsx';
import { ResultsByProduct } from './ResultsByProduct.tsx';
import { ResultsSummary } from './ResultsSummary.tsx';

const NO_FILTER: ResultFilter = { text: '', hideExpired: false };

/** Scrolls to a group's title and moves the focus there. */
function jumpTo(id: string) {
  const title = document.getElementById(id);
  if (!title) return;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  title.scrollIntoView({ behavior: still ? 'auto' : 'smooth', block: 'start' });
  title.focus({ preventScroll: true });
}

const flyersOf = (n: number) => `${n} volantin${n === 1 ? 'o' : 'i'}`;

/** One line on how the search went: idle, running, failed, or what it found. */
function SearchStatus({ search, rows }: { search: SearchState; rows: number }) {
  const { phase, flyers } = search;
  const n = flyers.length;
  if (phase === 'idle')
    return (
      <p className="text-muted-foreground text-sm">
        Premi Cerca per cercare nei volantini scaricati.
      </p>
    );
  if (phase === 'running')
    return (
      <p className="text-muted-foreground flex items-center gap-2 text-sm">
        <Spinner /> Ricerca in corso…
      </p>
    );
  if (phase === 'failed')
    return (
      <p className="text-destructive flex items-center gap-2 text-sm">
        <TriangleAlert className="size-4 shrink-0" />
        La ricerca non è riuscita: {search.error}
      </p>
    );
  return (
    <p className="text-muted-foreground text-sm">
      {rows > 0
        ? `Cercato in ${flyersOf(n)} scaricat${n === 1 ? 'o' : 'i'}.`
        : n > 0
          ? `Nessun prodotto trovato in ${flyersOf(n)}.`
          : 'Nessun volantino scaricato di queste insegne vicino alla località scelta.'}
    </p>
  );
}

/** Flyers of the chosen retailers still to download: the search went on without them. */
function NotDownloaded({ count }: { count: number }) {
  if (count === 0) return null;
  return (
    <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      {flyersOf(count)} non ancora scaricat{count === 1 ? 'o' : 'i'}.
    </p>
  );
}

export const ResultsView = () => {
  const {
    active: preset,
    presets,
    catalog,
    search,
    flyers,
    shopping,
    editor,
    selectPreset,
    searchBlocker,
    downloaded,
    startSearch,
    place,
  } = useVolantini();
  const bySlug = catalog.bySlug;
  const catalogReady = catalog.retailers.length > 0;
  const rows = useMemo<RowData[]>(
    () =>
      search.flyers.flatMap((flyer) =>
        (flyer.products ?? []).map((p) => ({
          productName: p.name,
          productImage: p.imageUrl,
          price: p.price,
          flyerName: flyer.name,
          flyerUrl: flyer.url ?? '',
          validUntil: flyer.validUntil ?? null,
          ...(flyer.slug && { retailerSlug: flyer.slug }),
          ...(flyer.title && { flyerTitle: flyer.title }),
          ...(flyer.imageUrl && { flyerImage: flyer.imageUrl }),
          ...(p.query !== undefined && { query: p.query }),
          ...(p.page !== undefined && { page: p.page }),
        })),
      ),
    [search.flyers],
  );

  // Flyers left out of the results: they stay out across searches, until the
  // place or the active preset changes (other flyers).
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set());
  const flyersFor = `${preset?.id ?? ''}|${placeKey(place)}`;
  const [excludedFor, setExcludedFor] = useState(flyersFor);
  if (excludedFor !== flyersFor) {
    setExcludedFor(flyersFor);
    setExcluded(new Set());
  }
  // The text filter: each new search starts without one.
  const [filter, setFilter] = useState(NO_FILTER);
  const [shownFor, setShownFor] = useState(search.id);
  if (shownFor !== search.id) {
    setShownFor(search.id);
    setFilter(NO_FILTER);
  }
  const shownRows = useMemo(() => onlyFlyers(rows, excluded), [rows, excluded]);
  const queries = useMemo(() => preset?.products.map((p) => p.name) ?? [], [preset]);
  const groups = useMemo(
    () => resultGroups(shownRows, queries, filter),
    [shownRows, queries, filter],
  );
  const groupsId = useId();
  const groupId = (i: number) => `${groupsId}-${i}`;
  const running = search.phase === 'running';
  const toggleFlyer = (url: string, included: boolean) =>
    setExcluded((prev) => {
      const next = new Set(prev);
      if (included) next.delete(url);
      else next.add(url);
      return next;
    });

  if (!preset)
    return (
      <Empty className="border">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <ListChecks />
          </EmptyMedia>
          <EmptyTitle>Nessun preset</EmptyTitle>
          <EmptyDescription>
            Crea un preset con le insegne e i prodotti da cercare.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button onClick={editor.openCreate}>
            <Plus /> Crea preset
          </Button>
          <Link to="/volantini/importa" className={buttonVariants({ variant: 'link' })}>
            Hai già usato dove-conviene? Porta qui i tuoi dati
          </Link>
        </EmptyContent>
      </Empty>
    );

  return (
    <div className="space-y-4">
      <PresetSummary
        preset={preset}
        presets={presets}
        bySlug={bySlug}
        catalogReady={catalogReady}
        onSelect={selectPreset}
        onEdit={() => editor.openEdit(preset.id)}
        running={running}
        blocker={searchBlocker}
        downloaded={downloaded}
        onSearch={startSearch}
      >
        <FlyersPanel
          flyers={flyers}
          excluded={excluded}
          onToggle={toggleFlyer}
          onAll={() => setExcluded(new Set())}
        />
      </PresetSummary>
      <Card>
        <CardHeader>
          <CardTitle>Risultati</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <div aria-live="polite">
            <SearchStatus search={search} rows={rows.length} />
          </div>
          <NotDownloaded count={search.notDownloaded} />
          {shownRows.length > 0 && (
            <ResultsSummary
              groups={groups}
              bySlug={bySlug}
              running={running}
              onJump={(i) => jumpTo(groupId(i))}
            />
          )}
          {/* A new search starts with every group showing its first offers. */}
          <ResultsByProduct
            key={search.id}
            groups={groups}
            total={shownRows.length}
            filter={filter}
            onFilterChange={setFilter}
            groupId={groupId}
            running={running}
            isInCart={shopping.has}
            onToggleCart={shopping.toggle}
          />
        </CardContent>
      </Card>
    </div>
  );
};
