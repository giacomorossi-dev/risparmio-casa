// The results page: the active preset, then what the search found and how
// the search is going.

import type { RowData } from '@rc/dc/model';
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
import { progress, type SearchState } from '../lib/search.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { FlyerStrip } from './FlyerStrip.tsx';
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

const flyers = (n: number) => `${n} volantin${n === 1 ? 'o' : 'i'}`;
const read = (n: number) => `${flyers(n)} lett${n === 1 ? 'o' : 'i'}`;

/** One line on how the search went: running, empty, cancelled, failed. */
function SearchStatus({ search, rows }: { search: SearchState; rows: number }) {
  const { phase, flyersRead } = search;
  if (phase === 'idle')
    return (
      <p className="text-muted-foreground text-sm">
        Premi Cerca per leggere i volantini delle insegne del preset.
      </p>
    );
  if (phase === 'running') {
    const { done, total } = progress(search);
    if (total === null)
      return (
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <Spinner /> Ricerca in corso: cerco i volantini vicini…
        </p>
      );
    return (
      <div className="grid gap-1.5">
        <p className="text-muted-foreground flex items-center gap-2 text-sm">
          <Spinner /> Ricerca in corso… {done} di {flyers(total)}
        </p>
        <div
          role="progressbar"
          aria-label="Volantini letti"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={done}
          className="bg-muted h-1.5 overflow-hidden rounded-full"
        >
          <div
            className="bg-primary h-full transition-[width] duration-300"
            style={{ width: `${total ? (100 * done) / total : 0}%` }}
          />
        </div>
      </div>
    );
  }
  if (phase === 'failed')
    return (
      <p className="text-destructive flex items-center gap-2 text-sm">
        <TriangleAlert className="size-4 shrink-0" />
        La ricerca non è riuscita: {search.errors.at(-1)}
      </p>
    );
  if (phase === 'cancelled')
    return <p className="text-muted-foreground text-sm">Ricerca annullata: {read(flyersRead)}.</p>;
  return (
    <p className="text-muted-foreground text-sm">
      {rows > 0
        ? `${read(flyersRead)}.`
        : flyersRead > 0
          ? `Nessun prodotto trovato in ${flyers(flyersRead)}.`
          : 'Nessun volantino di queste insegne vicino alla località scelta.'}
    </p>
  );
}

/** Flyers dc didn't give and other problems: the search went on anyway. */
function SearchWarnings({ search }: { search: SearchState }) {
  const { unread, errors, phase } = search;
  // A failed search already shows its last error.
  const shown = phase === 'failed' ? errors.slice(0, -1) : errors;
  if (unread.length === 0 && shown.length === 0) return null;
  const one = unread.length === 1;
  return (
    <div className="grid gap-1 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      {unread.length > 0 && (
        <p>
          {unread.length} {one ? 'volantino non letto' : 'volantini non letti'} (dc non{' '}
          {one ? "l'ha dato" : 'li ha dati'}): {unread.join(', ')}.
        </p>
      )}
      {shown.map((e, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: an append-only list of messages that may repeat
        <p key={i}>{e}</p>
      ))}
    </div>
  );
}

export const ResultsView = () => {
  const {
    active: preset,
    presets,
    catalog,
    search,
    shopping,
    editor,
    selectPreset,
    searchBlocker,
    startSearch,
  } = useVolantini();
  const bySlug = catalog.bySlug;
  const catalogReady = catalog.retailers.length > 0;
  const rows = useMemo<RowData[]>(
    () =>
      search.results.flatMap((flyer) =>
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
        })),
      ),
    [search.results],
  );

  // Flyers left out of the results and the text filter: each new search
  // starts with all flyers and no filter.
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set());
  const [filter, setFilter] = useState(NO_FILTER);
  const [shownFor, setShownFor] = useState(search.id);
  if (shownFor !== search.id) {
    setShownFor(search.id);
    setExcluded(new Set());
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
        onSearch={startSearch}
        onCancel={search.cancel}
      />
      <Card>
        <CardHeader>
          <CardTitle>Risultati</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3">
          <div aria-live="polite">
            <SearchStatus search={search} rows={rows.length} />
          </div>
          <SearchWarnings search={search} />
          {shownRows.length > 0 && (
            <ResultsSummary
              groups={groups}
              bySlug={bySlug}
              running={running}
              onJump={(i) => jumpTo(groupId(i))}
            />
          )}
          {search.results.length > 0 && (
            <FlyerStrip
              flyers={search.results}
              excluded={excluded}
              onToggle={toggleFlyer}
              onAll={() => setExcluded(new Set())}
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
