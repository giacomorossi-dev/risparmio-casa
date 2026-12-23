// La scheda Offerte: "Cosa cerco" in alto; sotto, le offerte dei volantini già
// letti, con i filtri fermi in alto: a sinistra i gruppi (prodotti del preset,
// insegne o categorie), a destra le offerte di quello scelto. La ricerca
// riparte da sola.

import { type Flyer, placeKey, type RowData } from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import { Spinner } from '@rc/ui/components/spinner';
import { Link } from '@tanstack/react-router';
import { Plus } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { GroupNavigation } from '../components/GroupPanes.tsx';
import { filterOffers, NO_OFFER_FILTER, type OfferFilter, shopsOf } from '../lib/offerFilters.ts';
import { offerSections } from '../lib/offerTable.ts';
import { useOfferView } from '../lib/offerView.ts';
import { groupByQuery } from '../lib/results.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { OfferFilters } from './OfferFilters.tsx';
import { OffersTable } from './OffersTable.tsx';
import { SearchSetup } from './SearchSetup.tsx';

const rowsOf = (flyers: readonly Flyer[]): RowData[] =>
  flyers.flatMap((flyer) =>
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
  );

interface ShownSearch {
  flyers: Flyer[];
  /** Una ricerca per questo preset ha già risposto: solo allora "nessuna offerta" è vero. */
  answered: boolean;
  /** Perché l'ultima ricerca non è riuscita, o null. */
  error: string | null;
}

/** I volantini della ricerca precedente restano a schermo finché arriva la nuova. */
function useShownFlyers(presetId: string | null): ShownSearch {
  const { search } = useVolantini();
  const [last, setLast] = useState<{ presetId: string | null; flyers: Flyer[] } | null>(null);
  if (search.phase === 'done' && last?.flyers !== search.flyers)
    setLast({ presetId, flyers: search.flyers });
  const own = last?.presetId === presetId ? last : null;
  return {
    flyers: search.phase === 'done' ? search.flyers : (own?.flyers ?? []),
    answered: search.phase === 'done' || own !== null,
    error: search.phase === 'failed' ? (search.error ?? 'errore sconosciuto') : null,
  };
}

/** La ricerca riparte da sola, 250 ms dopo l'ultima modifica. */
function useLiveSearch(key: string | null, blocked: boolean, start: () => void) {
  const startRef = useRef(start);
  useEffect(() => {
    startRef.current = start;
  });
  useEffect(() => {
    if (key === null || blocked) return;
    const timer = setTimeout(() => startRef.current(), 250);
    return () => clearTimeout(timer);
  }, [key, blocked]);
}

/** I filtri valgono per un preset: cambiandolo ripartono vuoti. */
function useFilter(presetId: string | null) {
  const [state, setState] = useState({ presetId, filter: NO_OFFER_FILTER });
  const filter = state.presetId === presetId ? state.filter : NO_OFFER_FILTER;
  return [filter, (f: OfferFilter) => setState({ presetId, filter: f })] as const;
}

/** In quanti volantini cerco, quanti mancano, o perché la ricerca non parte o non è riuscita. */
function SearchStatus({ shown, onGoToFlyers }: { shown: ShownSearch; onGoToFlyers: () => void }) {
  const { activeFlyers, searchBlocker, search, startSearch } = useVolantini();
  const running =
    search.phase === 'running' ||
    (searchBlocker === null && !shown.answered && shown.error === null);
  const read = activeFlyers.filter(
    (f) => f.status === 'downloaded' && f.skippedFromPage === null,
  ).length;
  const toRead = activeFlyers.filter((f) => !f.expired && f.status !== 'downloaded').length;
  return (
    <p
      aria-live="polite"
      className="text-muted-foreground flex flex-wrap items-center gap-2 text-sm"
    >
      {running && <Spinner />}
      {searchBlocker ??
        (shown.answered
          ? `Offerte di ${read} volantin${read === 1 ? 'o' : 'i'} della spesa già lett${read === 1 ? 'o' : 'i'}.`
          : shown.error === null && 'Cerco le offerte…')}
      {searchBlocker === null && shown.error !== null && (
        <span role="alert" className="text-destructive flex flex-wrap items-center gap-2">
          La ricerca non è riuscita: {shown.error}.
          <Button variant="outline" size="xs" onClick={startSearch}>
            Riprova la ricerca
          </Button>
        </span>
      )}
      {toRead > 0 && (
        <Button variant="link" size="sm" className="h-auto p-0" onClick={onGoToFlyers}>
          {toRead} ancora da leggere
        </Button>
      )}
    </p>
  );
}

export function OfferteTab({
  onEditPreset,
  onNewPreset,
  onGoToFlyers,
  group,
  onGroup,
  onBack,
}: {
  onEditPreset: (id: string) => void;
  onNewPreset: () => void;
  onGoToFlyers: () => void;
  /** Il gruppo scelto, dall'indirizzo. */
  group: string | undefined;
  onGroup: (key: string, how: GroupNavigation) => void;
  onBack: () => void;
}) {
  const v = useVolantini();
  const { active, place, searchBlocker } = v;
  // Non i volantini letti: quando uno finisce di leggersi la ricerca la ripete il provider.
  const key = active
    ? JSON.stringify([active.id, active.retailers, active.products, placeKey(place)])
    : null;
  useLiveSearch(key, searchBlocker !== null, v.startSearch);
  const shown = useShownFlyers(active?.id ?? null);
  const { flyers } = shown;
  const [filter, setFilter] = useFilter(active?.id ?? null);
  const rows = useMemo(() => rowsOf(flyers), [flyers]);
  const shops = useMemo(() => shopsOf(rows), [rows]);
  const filtering =
    filter.text.trim() !== '' || filter.hiddenShops.size > 0 || filter.validUntil !== null;
  const names = useMemo(() => active?.products.map((p) => p.name) ?? [], [active]);
  const [{ grouping: saved, sort }, setView] = useOfferView();
  const { categories } = v;
  const withCategories = categories.list.length > 0;
  // Per categoria senza più categorie: per prodotto (quello salvato resta).
  const grouping = saved === 'categoria' && !withCategories ? 'ricerca' : saved;
  const sections = useMemo(
    () =>
      offerSections(groupByQuery(filterOffers(rows, filter), names), grouping, sort, categories),
    [rows, filter, names, grouping, sort, categories],
  );

  if (!active)
    return (
      <div className="grid max-w-prose justify-items-start gap-3">
        <p>
          Un preset è un elenco di negozi e di prodotti da cercare nei loro volantini: per esempio
          «Spesa della settimana» o «Detersivi».
        </p>
        <div className="flex flex-wrap items-center gap-4">
          <Button onClick={onNewPreset}>
            <Plus /> Crea il primo preset
          </Button>
          <Link to="/volantini/importa" className="text-sm underline underline-offset-4">
            Importa i dati di dove-conviene
          </Link>
        </div>
      </div>
    );

  const results = searchBlocker === null && shown.answered;
  return (
    <div className="grid gap-8">
      <div className="max-w-4xl">
        <SearchSetup onEditPreset={onEditPreset} onNewPreset={onNewPreset} />
      </div>
      {active.products.length === 0 ? (
        <p className="text-muted-foreground">
          Aggiungi un prodotto qui sopra per vedere le offerte nei volantini.
        </p>
      ) : (
        <div className="grid gap-3">
          <SearchStatus shown={shown} onGoToFlyers={onGoToFlyers} />
          {searchBlocker === null && rows.length > 0 && (
            <OfferFilters
              shops={shops}
              filter={filter}
              onChange={setFilter}
              grouping={grouping}
              onGrouping={(g) => setView({ grouping: g, sort })}
              withCategories={withCategories}
            />
          )}
          {results && sections.length === 0 && (
            <p className="text-muted-foreground py-3 text-sm">
              {filtering
                ? 'Nessuna offerta con questi filtri.'
                : 'Nessuna offerta nei volantini letti di questi negozi.'}
            </p>
          )}
          {results && (
            <OffersTable
              sections={sections}
              grouping={grouping}
              sort={sort}
              onSort={(s) => setView({ grouping: saved, sort: s })}
              filtering={filtering}
              group={group}
              onGroup={onGroup}
              onBack={onBack}
            />
          )}
        </div>
      )}
    </div>
  );
}
