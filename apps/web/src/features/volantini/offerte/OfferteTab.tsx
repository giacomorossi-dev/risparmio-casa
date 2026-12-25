// La scheda Offerte: in alto si aggiunge un prodotto a un preset; sotto, le offerte
// dei volantini già letti di tutti i preset (o di quello del filtro), con i filtri
// fermi in alto: a sinistra i gruppi (prodotti dei preset, insegne o categorie), a
// destra le offerte di quello scelto. La ricerca riparte da sola.

import { type Flyer, type Preset, placeKey, type RowData } from '@rc/dc/model';
import { Button, buttonVariants } from '@rc/ui/components/button';
import { Spinner } from '@rc/ui/components/spinner';
import { Link } from '@tanstack/react-router';
import { Layers, Plus } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { EmptyState } from '../components/EmptyState.tsx';
import type { GroupNavigation } from '../components/GroupPanes.tsx';
import { filterOffers, NO_OFFER_FILTER, type OfferFilter, shopsOf } from '../lib/offerFilters.ts';
import { offerSections } from '../lib/offerTable.ts';
import { useOfferView } from '../lib/offerView.ts';
import {
  mergeResults,
  type PresetResult,
  scopedPresets,
  searchedNames,
} from '../lib/presetScope.ts';
import { groupByQuery } from '../lib/results.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { AddProduct } from './AddProduct.tsx';
import { OfferFilters } from './OfferFilters.tsx';
import { OffersTable } from './OffersTable.tsx';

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
  /** Le risposte delle ricerche, una per preset. */
  results: PresetResult[];
  /** Una ricerca ha già risposto: solo allora "nessuna offerta" è vero. */
  answered: boolean;
  /** Perché l'ultima ricerca non è riuscita, o null. */
  error: string | null;
}

/** Le risposte della ricerca precedente restano a schermo finché arriva la nuova. */
function useShownResults(): ShownSearch {
  const { search } = useVolantini();
  const [last, setLast] = useState<PresetResult[] | null>(null);
  if (search.phase === 'done' && last !== search.results) setLast(search.results);
  return {
    results: search.phase === 'done' ? search.results : (last ?? []),
    answered: search.phase === 'done' || last !== null,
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

/** In quanti volantini cerco, quanti mancano, o perché la ricerca non parte o non è riuscita. */
function SearchStatus({
  shown,
  scoped,
  onGoToFlyers,
}: {
  shown: ShownSearch;
  /** I preset del filtro: si contano i volantini delle loro insegne. */
  scoped: readonly Preset[];
  onGoToFlyers: () => void;
}) {
  const { flyers, searchBlocker, search, startSearch } = useVolantini();
  const slugs = new Set(scoped.flatMap((p) => p.retailers));
  const all = (flyers.data?.flyers ?? []).filter(
    (f) => f.retailerSlug !== null && slugs.has(f.retailerSlug),
  );
  const running =
    search.phase === 'running' ||
    (searchBlocker === null && !shown.answered && shown.error === null);
  // Letti e con prodotti: un volantino letto senza prodotti non dà offerte.
  const read = all.filter(
    (f) => f.status === 'downloaded' && f.skippedFromPage === null && f.productCount > 0,
  ).length;
  const toRead = all.filter((f) => !f.expired && f.status !== 'downloaded').length;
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
  onGoToFlyers,
  group,
  onGroup,
  onBack,
}: {
  onGoToFlyers: () => void;
  /** Il gruppo scelto, dall'indirizzo. */
  group: string | undefined;
  onGroup: (key: string, how: GroupNavigation) => void;
  onBack: () => void;
}) {
  const v = useVolantini();
  const { presets, place, searchBlocker } = v;
  // Non i volantini letti: quando uno finisce di leggersi la ricerca la ripete il provider.
  const key =
    presets.length > 0
      ? JSON.stringify([presets.map((p) => [p.id, p.retailers, p.products]), placeKey(place)])
      : null;
  useLiveSearch(key, searchBlocker !== null, v.startSearch);
  const shown = useShownResults();
  const [filter, setFilter] = useState<OfferFilter>(NO_OFFER_FILTER);
  // Il preset del filtro (non si ricorda); uno che sparisce vale «Tutti».
  const [presetFilter, setPresetFilter] = useState<string | null>(null);
  const chosen = presets.some((p) => p.id === presetFilter) ? presetFilter : null;
  const scoped = useMemo(() => scopedPresets(presets, chosen), [presets, chosen]);
  const flyers = useMemo(
    () => mergeResults(shown.results, new Set(scoped.map((p) => p.id))),
    [shown.results, scoped],
  );
  const rows = useMemo(() => rowsOf(flyers), [flyers]);
  const shops = useMemo(() => shopsOf(rows), [rows]);
  const filtering =
    chosen !== null ||
    filter.text.trim() !== '' ||
    filter.hiddenShops.size > 0 ||
    filter.validUntil !== null;
  const names = useMemo(() => searchedNames(scoped), [scoped]);
  const [{ grouping, sort }, setView] = useOfferView();
  const { categories } = v;
  const sections = useMemo(
    () =>
      offerSections(groupByQuery(filterOffers(rows, filter), names), grouping, sort, categories),
    [rows, filter, names, grouping, sort, categories],
  );

  if (presets.length === 0)
    return (
      <EmptyState
        icon={Layers}
        title="Ancora nessun preset"
        actions={
          <>
            <Link to="/volantini/preset" className={buttonVariants()}>
              <Plus /> Crea il primo preset
            </Link>
            <Link to="/volantini/importa" className="text-sm underline underline-offset-4">
              Importa i dati di dove-conviene
            </Link>
          </>
        }
      >
        <p>
          Un preset è un elenco di negozi e di prodotti da cercare nei loro volantini: per esempio
          «Spesa della settimana» o «Detersivi».
        </p>
        {/* Senza località scelta vale Rimini: chi abita altrove lo deve sapere subito. */}
        <p className="mt-2">
          I volantini sono quelli dei negozi vicini a {place.name}: se non è la tua zona, cambiala
          da «Sei qui» qui sopra.
        </p>
      </EmptyState>
    );

  const results = searchBlocker === null && shown.answered;
  return (
    <div className="grid gap-8">
      <AddProduct filterPreset={chosen} />
      {searchedNames(presets).length === 0 ? (
        <p className="text-muted-foreground">
          Aggiungi un prodotto qui sopra per vedere le offerte nei volantini.
        </p>
      ) : (
        <div className="grid gap-3">
          <SearchStatus shown={shown} scoped={scoped} onGoToFlyers={onGoToFlyers} />
          {/* Anche senza offerte: la barra non compare e sparisce secondo i risultati. */}
          {searchBlocker === null && (
            <OfferFilters
              presets={presets}
              preset={chosen}
              onPreset={setPresetFilter}
              shops={shops}
              loading={!results && shown.error === null}
              filter={filter}
              onChange={setFilter}
              grouping={grouping}
              onGrouping={(g) => setView({ grouping: g, sort })}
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
              onSort={(s) => setView({ grouping, sort: s })}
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
