// Multi-select of retailers from the local national list, filterable by
// name and category. Reusable: it only knows the selected slugs.
import { type BuildProgress, CATEGORIES, type CatalogStatus, categorySlug } from '@rc/dc/model';
import { Avatar, AvatarFallback, AvatarImage } from '@rc/ui/components/avatar';
import { Badge } from '@rc/ui/components/badge';
import { Button } from '@rc/ui/components/button';
import { Checkbox } from '@rc/ui/components/checkbox';
import { Input } from '@rc/ui/components/input';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from '@rc/ui/components/item';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@rc/ui/components/select';
import { Spinner } from '@rc/ui/components/spinner';
import { RefreshCw } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { filterRetailers } from '../lib/retailerFilter.ts';
import { retailerInitials } from '../lib/retailers.ts';
import type { CatalogState } from '../lib/useCatalog.ts';

interface Props {
  value: string[];
  onChange: (slugs: string[]) => void;
  catalog: CatalogState;
}

/** Base UI's Select shows the label of the item matching the value. */
const CATEGORY_ITEMS = [
  { label: 'Tutte le categorie', value: null },
  ...CATEGORIES.map((c) => ({ label: c.name, value: categorySlug(c) })),
];

/**
 * Rows drawn at a time: all 937 at once froze phone-class CPUs and
 * requested every logo. More are drawn as the list scrolls.
 */
const PAGE = 50;

const PHASES: Record<BuildProgress['phase'], string> = {
  sitemaps: 'Elenco insegne',
  pages: 'Pagine insegne',
  kinds: 'Negozi o marchi',
};

function BuildBar({ progress }: { progress: BuildProgress | null }) {
  const pct = progress?.total ? (100 * progress.done) / progress.total : 0;
  return (
    <div className="grid gap-1.5">
      <div className="bg-muted h-2 overflow-hidden rounded-full">
        <div
          className="bg-primary h-full transition-[width] duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
      <p className="text-muted-foreground text-xs">
        {progress ? `${PHASES[progress.phase]}: ${progress.done} di ${progress.total}` : 'Avvio…'}
      </p>
    </div>
  );
}

/** "937 insegne, aggiornate il 14/10/2026 · Aggiorna", or the update's progress. */
function CatalogInfo({ status, onUpdate }: { status: CatalogStatus; onUpdate: () => void }) {
  if (status.building)
    return (
      <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
        <Spinner /> Aggiornamento insegne
        {status.progress && ` ${status.progress.done}/${status.progress.total}`}
      </span>
    );
  return (
    <span className="text-muted-foreground flex items-center gap-2 text-xs">
      {status.updatedAt &&
        `${status.count} insegne, aggiornate il ${new Date(status.updatedAt).toLocaleDateString(
          'it-IT',
        )}`}
      <Button type="button" variant="ghost" size="sm" onClick={onUpdate}>
        <RefreshCw /> Aggiorna
      </Button>
    </span>
  );
}

export const RetailerSelect = ({ value, onChange, catalog }: Props) => {
  const { status, retailers, bySlug, update, error, retry } = catalog;
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const [onlySelected, setOnlySelected] = useState(false);

  // Typing stays responsive: the list follows a moment later.
  const deferredQuery = useDeferredValue(query);

  const selected = useMemo(() => new Set(value), [value]);
  // Slugs no longer in the list stay in `value` but are not counted or shown.
  const selectedCount = value.filter((s) => bySlug.has(s)).length;
  const showOnlySelected = onlySelected && selectedCount > 0;
  const visible = useMemo(
    () =>
      filterRetailers(
        retailers,
        { query: deferredQuery, category, onlySelected: showOnlySelected },
        selected,
      ),
    [retailers, deferredQuery, category, showOnlySelected, selected],
  );

  // Back to the first rows whenever the filters change.
  const [limit, setLimit] = useState(PAGE);
  const filterKey = `${deferredQuery}|${category}|${showOnlySelected}`;
  const [prevFilterKey, setPrevFilterKey] = useState(filterKey);
  if (filterKey !== prevFilterKey) {
    setPrevFilterKey(filterKey);
    setLimit(PAGE);
  }
  const shown = visible.slice(0, limit);
  const hasMore = shown.length < visible.length;

  // Draw more rows when the end of the list scrolls into view.
  const listRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new `limit` observes again, so a list still short of the bottom keeps drawing
  useEffect(() => {
    const end = endRef.current;
    if (!hasMore || !end) return;
    const observer = new IntersectionObserver(
      ([entry]) => entry?.isIntersecting && setLimit((l) => l + PAGE),
      { root: listRef.current, rootMargin: '200px' },
    );
    observer.observe(end);
    return () => observer.disconnect();
  }, [hasMore, limit]);

  const toggle = (slug: string, checked: boolean) => {
    const next = checked ? [...value, slug] : value.filter((s) => s !== slug);
    // Unticking the last one leaves "only selected" mode, or the next tick
    // would suddenly hide every other retailer.
    if (!next.some((s) => bySlug.has(s))) setOnlySelected(false);
    onChange(next);
  };

  if (error)
    return (
      <p className="bg-muted/40 flex flex-wrap items-center gap-2 rounded-lg border p-4 text-sm">
        {error}
        <Button size="sm" variant="outline" onClick={retry}>
          <RefreshCw /> Riprova
        </Button>
      </p>
    );

  if (!status)
    return (
      <p className="text-muted-foreground flex items-center gap-2 text-sm">
        <Spinner /> Caricamento insegne…
      </p>
    );

  if (status.count === 0)
    return (
      <div className="bg-muted/40 grid gap-3 rounded-lg border p-4 text-sm">
        {status.building ? (
          <>
            <p>
              <strong>Prima configurazione.</strong> Sto scaricando da dc l'elenco completo delle
              insegne. Va piano apposta per non sovraccaricare dc: circa un'ora. Se chiudi l'app
              riprende da dove era arrivata.
            </p>
            <BuildBar progress={status.progress} />
          </>
        ) : (
          <p className="flex flex-wrap items-center gap-2">
            Non sono riuscito a scaricare l'elenco delle insegne
            {status.error && `: ${status.error}`}.
            <Button size="sm" variant="outline" onClick={update}>
              <RefreshCw /> Riprova
            </Button>
          </p>
        )}
      </div>
    );

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap gap-2">
        <Input
          className="min-w-40 flex-1"
          placeholder="Cerca un'insegna"
          aria-label="Cerca per nome"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Select items={CATEGORY_ITEMS} value={category} onValueChange={(v) => setCategory(v)}>
          <SelectTrigger className="w-48" aria-label="Categoria">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectGroup>
              {CATEGORY_ITEMS.map((c) => (
                <SelectItem key={c.value ?? 'all'} value={c.value}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
        <Button
          type="button"
          variant={showOnlySelected ? 'secondary' : 'outline'}
          disabled={selectedCount === 0}
          aria-pressed={showOnlySelected}
          onClick={() => setOnlySelected(!showOnlySelected)}
        >
          {selectedCount} selezionat{selectedCount === 1 ? 'a' : 'e'}
        </Button>
      </div>

      <ItemGroup ref={listRef} className="max-h-96 overflow-y-auto rounded-lg border">
        {visible.length === 0 ? (
          <p className="text-muted-foreground py-6 text-center text-sm">Nessuna insegna trovata.</p>
        ) : (
          shown.map((r) => (
            <Item
              key={r.slug}
              size="sm"
              // biome-ignore lint/a11y/noLabelWithoutControl: the Checkbox below is the control, inside this label
              render={<label />}
              className="has-data-checked:bg-muted/60 cursor-pointer"
            >
              <ItemMedia>
                <Avatar>
                  <AvatarImage src={r.imageUrl} alt="" />
                  <AvatarFallback>{retailerInitials(r.name)}</AvatarFallback>
                </Avatar>
              </ItemMedia>
              <ItemContent>
                <ItemTitle>{r.name}</ItemTitle>
                <Badge variant="secondary">{r.category.name}</Badge>
              </ItemContent>
              <ItemActions>
                <Checkbox
                  checked={selected.has(r.slug)}
                  onCheckedChange={(checked) => toggle(r.slug, checked)}
                />
              </ItemActions>
            </Item>
          ))
        )}
        {hasMore && <div ref={endRef} aria-hidden className="h-px shrink-0" />}
      </ItemGroup>

      <CatalogInfo status={status} onUpdate={update} />
    </div>
  );
};
