// La scheda Volantini: i volantini delle insegne di tutti i preset, perché la
// coda li legge tutti. Filtri per stato e per insegna, la coda in alto, e
// l'elenco (`FlyersTable`) con l'azione che serve a ognuno.

import type { PlaceFlyers, SavedFlyer } from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@rc/ui/components/select';
import { cn } from '@rc/ui/lib/utils';
import { RefreshCw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { makeApiClient } from '../../../lib/api.ts';
import { ServerText } from '../components/ServerText.tsx';
import { autoScanText } from '../lib/autoScan.ts';
import { isSkipped, queueNotice, toDownload } from '../lib/flyers.ts';
import { calmTitle } from '../lib/sameProduct.ts';
import type { FlyersState } from '../lib/useFlyers.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { FlyersTable } from './FlyersTable.tsx';

type Filter = 'all' | 'read' | 'skipped' | 'toRead' | 'expired';

const FILTERS: { key: Filter; label: string; test: (f: SavedFlyer) => boolean }[] = [
  { key: 'all', label: 'Tutti', test: () => true },
  {
    key: 'read',
    label: 'Letti',
    test: (f) => !f.expired && f.status === 'downloaded' && !isSkipped(f),
  },
  { key: 'skipped', label: 'Saltati, non spesa', test: (f) => !f.expired && isSkipped(f) },
  { key: 'toRead', label: 'Da leggere', test: (f) => !f.expired && f.status !== 'downloaded' },
  { key: 'expired', label: 'Scaduti', test: (f) => f.expired },
];

const ALL_SHOPS = 'all';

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

/** Le insegne, dal menu: tutte o una. */
function ShopFilter({
  shops,
  value,
  onChange,
}: {
  shops: string[];
  value: string;
  onChange: (v: string) => void;
}) {
  const items = [
    { value: ALL_SHOPS, label: 'Tutti i negozi' },
    ...shops.map((s) => ({ value: s, label: s })),
  ];
  return (
    <Select items={items} value={value} onValueChange={(v) => onChange(v ?? ALL_SHOPS)}>
      <SelectTrigger aria-label="Negozio" size="sm" className="min-w-40">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((i) => (
          <SelectItem key={i.value} value={i.value}>
            {i.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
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

export function FlyersTab() {
  const { flyers } = useVolantini();
  const [filter, setFilter] = useState<Filter>('all');
  const [shop, setShop] = useState(ALL_SHOPS);
  const data = flyers.data;
  if (!flyers.canScan)
    return (
      <p className="text-muted-foreground">
        Scegli i negozi in un preset per vedere i loro volantini.
      </p>
    );
  if (!data) return <p className="text-muted-foreground">Caricamento…</p>;
  const shops = [...new Set(data.flyers.map((f) => f.retailerName))].sort((a, b) =>
    a.localeCompare(b, 'it'),
  );
  // Un negozio sparito dall'elenco (cambio di località, volantini cancellati) torna a tutti:
  // con un negozio solo il menu non c'è e la griglia resterebbe vuota.
  const chosen = shops.includes(shop) ? shop : ALL_SHOPS;
  const ofShop = data.flyers.filter((f) => chosen === ALL_SHOPS || f.retailerName === chosen);
  // Solo quelli del negozio scelto: il pulsante parla di quello che si vede.
  const idle = toDownload(ofShop);
  const counts = new Map(FILTERS.map((x) => [x.key, ofShop.filter(x.test).length]));
  const test = FILTERS.find((x) => x.key === filter)?.test ?? (() => true);
  const shown = ofShop.filter(test);
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {shops.length > 1 && <ShopFilter shops={shops} value={chosen} onChange={setShop} />}
          <fieldset className="flex flex-wrap gap-1">
            <legend className="sr-only">Mostra</legend>
            {FILTERS.filter((x) => x.key === 'all' || (counts.get(x.key) ?? 0) > 0).map((x) => (
              <Button
                key={x.key}
                size="sm"
                variant={filter === x.key ? 'secondary' : 'ghost'}
                aria-pressed={filter === x.key}
                onClick={() => setFilter(x.key)}
              >
                {x.label}
                <span className="text-muted-foreground tabular-nums">{counts.get(x.key)}</span>
              </Button>
            ))}
          </fieldset>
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
      {data.flyers.length === 0 ? (
        <p className="text-muted-foreground">
          Nessun volantino trovato qui: premi «Cerca volantini nuovi».
        </p>
      ) : (
        <FlyersTable flyers={shown} actions={flyers} />
      )}
    </div>
  );
}
