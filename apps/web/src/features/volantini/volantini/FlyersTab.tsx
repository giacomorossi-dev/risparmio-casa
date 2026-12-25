// La scheda Volantini: i volantini delle insegne di tutti i preset, perché la
// coda li legge tutti. In alto i menu Stato e Preset, la ricerca e la coda; sotto,
// in due riquadri (`GroupPanes`), le insegne col numero di volantini e i
// volantini di quella scelta (`ShopFlyers`), con l'azione che serve a ognuno.

import type { PlaceFlyers, SavedFlyer } from '@rc/dc/model';
import { Button, buttonVariants } from '@rc/ui/components/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@rc/ui/components/select';
import { cn } from '@rc/ui/lib/utils';
import { Link } from '@tanstack/react-router';
import { LoaderCircle, Newspaper, Plus, RefreshCw } from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';

import { makeApiClient } from '../../../lib/api.ts';
import { EmptyState } from '../components/EmptyState.tsx';
import { type GroupNavigation, GroupPanes, type PaneItem } from '../components/GroupPanes.tsx';
import { PresetMenu } from '../components/PresetMenu.tsx';
import { RetailerLogo } from '../components/RetailerLogo.tsx';
import { ServerText } from '../components/ServerText.tsx';
import { autoScanText } from '../lib/autoScan.ts';
import { isSkipped, queueNotice, type ShopGroup, shopGroups, toDownload } from '../lib/flyers.ts';
import { presetsOfShop, presetsText } from '../lib/presetScope.ts';
import { calmTitle } from '../lib/sameProduct.ts';
import type { FlyersState } from '../lib/useFlyers.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { useWide } from '../lib/useWide.ts';
import { ShopFlyers } from './FlyersTable.tsx';

type Filter = 'all' | 'read' | 'skipped' | 'toRead' | 'expired';

type StatusFilter = {
  key: Filter;
  label: string;
  /** Con questa voce scelta e nessun volantino. */
  none: string;
  test: (f: SavedFlyer) => boolean;
};
const ALL: StatusFilter = {
  key: 'all',
  label: 'Tutti',
  none: 'Nessun volantino.',
  test: () => true,
};
// Tutte le voci ci sono sempre, anche a zero: è un menu, non compare e sparisce coi dati.
const FILTERS: StatusFilter[] = [
  ALL,
  {
    key: 'read',
    label: 'Letti',
    none: 'Nessun volantino letto.',
    test: (f) => !f.expired && f.status === 'downloaded' && !isSkipped(f),
  },
  {
    key: 'skipped',
    label: 'Saltati, non spesa',
    none: 'Nessun volantino saltato.',
    test: (f) => !f.expired && isSkipped(f),
  },
  {
    key: 'toRead',
    label: 'Da leggere',
    none: 'Nessun volantino da leggere.',
    test: (f) => !f.expired && f.status !== 'downloaded',
  },
  { key: 'expired', label: 'Scaduti', none: 'Nessun volantino scaduto.', test: (f) => f.expired },
];
const FILTER_ITEMS = FILTERS.map((x) => ({ value: x.key, label: x.label }));
const isFilter = (v: unknown): v is Filter => FILTERS.some((x) => x.key === v);

/** Il menu Stato, con quanti volantini ha ogni voce. */
function StatusMenu({
  filter,
  counts,
  onFilter,
}: {
  filter: Filter;
  counts: ReadonlyMap<Filter, number>;
  onFilter: (f: Filter) => void;
}) {
  return (
    <Select items={FILTER_ITEMS} value={filter} onValueChange={(v) => isFilter(v) && onFilter(v)}>
      <SelectTrigger aria-label="Stato" size="sm">
        <span aria-hidden className="text-muted-foreground">
          Stato:
        </span>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {FILTERS.map((x) => (
          <SelectItem key={x.key} value={x.key}>
            {x.label}
            <span className="text-muted-foreground tabular-nums">{counts.get(x.key)}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Cosa sta leggendo la coda, quanti ne aspettano, e se è ferma perché. */
function QueueBar({ data, flyers }: { data: PlaceFlyers; flyers: FlyersState }) {
  // Tutta la coda, non solo i volantini di questo elenco.
  const { reading, waiting } = data.activity;
  const notice = queueNotice(data.queue);
  if (!reading && waiting === 0 && !notice) return null;
  return (
    <div className="bg-accent/60 grid gap-2 rounded-xl p-4 text-sm">
      {reading && (
        <p>
          Sto leggendo <span className="font-medium">{reading.retailerName}</span>
          {reading.title && `, ${calmTitle(reading.title)}`}: pagina {reading.pagesRead} di{' '}
          {reading.pagesTotal ?? '?'}
          {waiting > 0 && `. Poi ${waiting} in coda`}.
        </p>
      )}
      {!reading && waiting > 0 && (
        <p>
          {waiting} volantin{waiting === 1 ? 'o' : 'i'} in coda.
        </p>
      )}
      {notice && (
        <p className="flex flex-wrap items-center gap-3">
          <span>
            <ServerText text={notice} />
          </span>
          {data.queue.state === 'stopped' && (
            <Button size="sm" variant="outline" onClick={flyers.resume}>
              Riprendi
            </Button>
          )}
        </p>
      )}
    </div>
  );
}

interface AutoScanStatus {
  enabled: boolean;
  ranAt: string | null;
  queued: number;
  errors: string[];
}

/**
 * Quando ha cercato da solo i volantini nuovi: si legge all'apertura della scheda
 * e di nuovo quando una ricerca in corso finisce. Durante la ricerca lo dice.
 */
function AutoScanLine({ searching }: { searching: boolean }) {
  const client = useMemo(() => makeApiClient(), []);
  const [status, setStatus] = useState<AutoScanStatus | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `searching` che cambia è il segnale per rileggere
  useEffect(() => {
    let live = true;
    client
      .GET('/api/volantini/auto-scan')
      .then(({ data }) => {
        if (live && data) setStatus(data);
      })
      // Senza risposta la riga non c'è: lo stato del server lo dicono già gli altri errori.
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [client, searching]);
  if (searching)
    return <p className="text-muted-foreground text-sm">Sto cercando i volantini nuovi…</p>;
  if (!status) return null;
  return (
    <div className="grid gap-1 text-sm">
      <p className="text-muted-foreground">{autoScanText(status, new Date())}</p>
      {status.errors.length > 0 && (
        <ul className="text-destructive grid gap-1">
          {status.errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Un'insegna nell'elenco: logo, nome, quanti volantini, e un segno se uno è in errore o in coda. */
function shopItem(g: ShopGroup, logo: ReactNode, note: string | undefined): PaneItem {
  const n = g.flyers.length;
  const reading = g.flyers.some((f) => f.status === 'downloading');
  return {
    key: g.key,
    title: g.name,
    note,
    mark: logo,
    count: n,
    unit: [
      n === 1 ? ' volantino' : ' volantini',
      g.failed && ', con un errore',
      g.busy && (reading ? ', in lettura' : ', in coda'),
    ]
      .filter(Boolean)
      .join(''),
    after: (g.failed || g.busy) && (
      <span aria-hidden className="flex shrink-0 items-center gap-1">
        {g.failed && <span className="bg-destructive size-2 rounded-full" />}
        {g.busy && <LoaderCircle className="text-primary size-3.5 motion-safe:animate-spin" />}
      </span>
    ),
  };
}

/**
 * Sul telefono, un'insegna aperta che un filtro (o la coda) toglie dall'elenco: si torna
 * all'elenco anche nell'indirizzo, così non si riapre da sola quando ricompare. Una volta
 * sola per insegna: tornare indietro nella cronologia non è immediato.
 */
function useLeaveGoneShop(gone: boolean, group: string | undefined, onBack: () => void) {
  const left = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!gone) {
      left.current = undefined;
      return;
    }
    if (left.current === group) return;
    left.current = group;
    onBack();
  }, [gone, group, onBack]);
}

/**
 * Il preset del filtro (non si ricorda; uno che sparisce vale «Tutti») e i volantini
 * delle sue insegne: con un preset scelto, tutta la scheda guarda solo quelli.
 */
function usePresetScope(flyers: readonly SavedFlyer[] | undefined) {
  const { presets } = useVolantini();
  const [presetFilter, setPresetFilter] = useState<string | null>(null);
  const chosen = presets.find((p) => p.id === presetFilter) ?? null;
  const all = (flyers ?? []).filter(
    (f) => !chosen || (f.retailerSlug !== null && chosen.retailers.includes(f.retailerSlug)),
  );
  return { chosen, choose: setPresetFilter, all };
}

/**
 * Perché l'elenco è vuoto: nessun volantino qui, nessuno delle insegne del preset
 * scelto, o nessuno con lo stato scelto.
 */
const emptyText = (total: number, inPreset: number, shown: number, none: string): string | null =>
  total === 0
    ? 'Nessun volantino trovato qui: premi «Cerca volantini nuovi».'
    : inPreset === 0
      ? 'Nessun volantino per le insegne di questo preset.'
      : shown === 0
        ? none
        : null;

export function FlyersTab({
  group,
  onGroup,
  onBack,
}: {
  /** L'insegna nell'indirizzo, se c'è. */
  group: string | undefined;
  onGroup: (key: string, how: GroupNavigation) => void;
  onBack: () => void;
}) {
  const { flyers, catalog, presets } = useVolantini();
  const [filter, setFilter] = useState<Filter>('all');
  const wide = useWide('lg');
  const data = flyers.data;
  const { chosen, choose, all } = usePresetScope(data?.flyers);
  // I numeri dei filtri e «Leggi i nuovi» contano tutte le insegne (del preset scelto, se c'è).
  const counts = new Map(FILTERS.map((x) => [x.key, all.filter(x.test).length]));
  const active = FILTERS.find((x) => x.key === filter) ?? ALL;
  const shown = all.filter(active.test);
  const groups = shopGroups(shown);
  useLeaveGoneShop(
    !wide && data != null && group !== undefined && !groups.some((g) => g.key === group),
    group,
    onBack,
  );
  if (!flyers.canScan)
    return (
      <EmptyState
        icon={Newspaper}
        title="Nessun negozio scelto"
        actions={
          <Link to="/volantini/preset" className={buttonVariants()}>
            {presets.length === 0 ? (
              <>
                <Plus /> Crea il primo preset
              </>
            ) : (
              'Vai ai preset'
            )}
          </Link>
        }
      >
        Scegli i negozi in un preset per vedere i loro volantini.
      </EmptyState>
    );
  if (!data) return <p className="text-muted-foreground">Caricamento…</p>;
  const idle = toDownload(all);
  const empty = emptyText(data.flyers.length, all.length, shown.length, active.none);
  const logo = (g: ShopGroup) => {
    const retailer = g.retailerSlug ? catalog.bySlug.get(g.retailerSlug) : undefined;
    return retailer && <RetailerLogo r={retailer} className="size-5" />;
  };
  // Sotto l'insegna i preset in cui sta.
  const note = (g: ShopGroup) => presetsText(presetsOfShop(presets, g.retailerSlug)) || undefined;
  return (
    <div className="grid gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <StatusMenu filter={filter} counts={counts} onFilter={setFilter} />
          <PresetMenu presets={presets} preset={chosen?.id ?? null} onPreset={choose} />
        </div>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="sm"
            disabled={flyers.scanning || data.searching}
            onClick={flyers.scan}
          >
            <RefreshCw className={cn((flyers.scanning || data.searching) && 'animate-spin')} />{' '}
            Cerca volantini nuovi
          </Button>
          {idle.length > 0 && (
            <Button size="sm" onClick={() => flyers.download(idle)}>
              {idle.length === 1 ? 'Leggi il nuovo' : `Leggi i ${idle.length} nuovi`}
            </Button>
          )}
        </div>
      </div>
      <AutoScanLine searching={data.searching} />
      {flyers.error && <p className="text-destructive text-sm">{flyers.error}</p>}
      {flyers.scanErrors.length > 0 && (
        <ul className="text-destructive grid gap-1 text-sm">
          {flyers.scanErrors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}
      <QueueBar data={data} flyers={flyers} />
      {empty ? (
        <p className="text-muted-foreground">{empty}</p>
      ) : (
        <GroupPanes
          items={groups.map((g) => shopItem(g, logo(g), note(g)))}
          label="Negozi"
          group={group}
          onGroup={onGroup}
          onBack={onBack}
          detail={(key, pane) => {
            const g = groups.find((x) => x.key === key);
            return g && <ShopFlyers group={g} pane={pane} actions={flyers} />;
          }}
        />
      )}
    </div>
  );
}
