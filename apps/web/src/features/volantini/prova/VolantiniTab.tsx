// Prototipo, scheda Volantini: una griglia sola di copertine, col negozio su
// ognuna, e un filtro per stato. In alto cosa sta leggendo la coda.

import type { PlaceFlyers, SavedFlyer } from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import { cn } from '@rc/ui/lib/utils';
import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { actionFor, queueNotice, toDownload } from '../lib/flyers.ts';
import { calmTitle } from '../lib/sameProduct.ts';
import type { FlyersState } from '../lib/useFlyers.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { dayMonth, RetailerLogo } from './Offerte.tsx';

const ACTION_LABEL = {
  download: 'Leggi',
  cancel: 'Annulla',
  retry: 'Riprova',
  readAll: 'Leggi comunque',
} as const;

type Filter = 'all' | 'read' | 'skipped' | 'toRead' | 'expired';

const skipped = (f: SavedFlyer) => f.status === 'downloaded' && f.skippedFromPage !== null;

const FILTERS: { key: Filter; label: string; test: (f: SavedFlyer) => boolean }[] = [
  { key: 'all', label: 'Tutti', test: () => true },
  {
    key: 'read',
    label: 'Letti',
    test: (f) => !f.expired && f.status === 'downloaded' && !skipped(f),
  },
  { key: 'skipped', label: 'Saltati, non spesa', test: (f) => !f.expired && skipped(f) },
  { key: 'toRead', label: 'Da leggere', test: (f) => !f.expired && f.status !== 'downloaded' },
  { key: 'expired', label: 'Scaduti', test: (f) => f.expired },
];

/** Cosa sta succedendo a un volantino, in parole. */
function status(f: SavedFlyer): string {
  if (f.status === 'downloading') return `Pagina ${f.pagesRead} di ${f.pagesTotal ?? '?'}`;
  if (f.status === 'queued') return 'In coda';
  if (f.expired) return 'Scaduto';
  if (skipped(f)) return 'Saltato: non è spesa';
  if (f.status === 'downloaded') return '';
  if (f.status === 'error') return 'Lettura non riuscita';
  return 'Da leggere';
}

function Progress({ value, total }: { value: number; total: number | null }) {
  const pct = total ? Math.round((value / total) * 100) : 0;
  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={total ?? 0}
      aria-valuenow={value}
      className="bg-muted/80 h-1.5 overflow-hidden"
    >
      <div className="bg-primary h-full" style={{ width: `${pct}%` }} />
    </div>
  );
}

/** Cosa sta leggendo la coda, quanti ne aspettano, e se è ferma perché. */
function QueueBar({ data, flyers }: { data: PlaceFlyers; flyers: FlyersState }) {
  const reading = data.flyers.find((f) => f.status === 'downloading');
  const waiting = data.flyers.filter((f) => f.status === 'queued').length;
  const notice = queueNotice(data.queue);
  if (!reading && waiting === 0 && !notice) return null;
  return (
    <div className="bg-accent/60 grid gap-2 rounded-xl p-4 text-sm">
      {reading && (
        <>
          <p>
            Sto leggendo <span className="font-medium">{reading.retailerName}</span>,{' '}
            {reading.title}: pagina {reading.pagesRead} di {reading.pagesTotal ?? '?'}
            {waiting > 0 && `. Poi ${waiting} in coda`}.
          </p>
          <Progress value={reading.pagesRead} total={reading.pagesTotal} />
        </>
      )}
      {!reading && waiting > 0 && <p>{waiting} volantini in coda.</p>}
      {notice && (
        <p className="flex flex-wrap items-center gap-3">
          {notice}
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

/** Il colore dell'etichetta sulla copertina: giallo i saltati, rosso la coda. */
function labelColor(f: SavedFlyer): string {
  if (skipped(f) && !f.expired) return 'bg-(--prova-giallo) text-(--prova-giallo-testo)';
  if (f.status === 'downloading' || f.status === 'queued')
    return 'bg-primary text-primary-foreground';
  return 'bg-background/95 text-foreground';
}

function FlyerCard({ f, flyers }: { f: SavedFlyer; flyers: FlyersState }) {
  const { catalog } = useVolantini();
  const retailer = f.retailerSlug ? catalog.bySlug.get(f.retailerSlug) : undefined;
  const action = actionFor(f);
  const until = dayMonth(f.expiresOn);
  const run = () => {
    if (action === 'cancel') flyers.cancel(f.id);
    else if (action === 'readAll') flyers.readAll(f.id);
    else flyers.download([f.id]);
  };
  const label = status(f);
  return (
    <li className="grid content-start gap-1.5">
      <a
        href={f.url}
        target="_blank"
        rel="noopener noreferrer"
        className="focus-visible:ring-ring relative overflow-hidden rounded-md outline-none focus-visible:ring-2 focus-visible:ring-offset-2"
      >
        <img
          src={f.imageUrl}
          alt={`Apri il volantino ${f.retailerName}, ${f.title ?? ''}`}
          loading="lazy"
          className={cn(
            'aspect-[3/4] w-full rounded-md border object-cover object-top shadow-[0_8px_18px_-12px_oklch(0.2_0.02_28/0.6)]',
            (skipped(f) || f.expired) && 'opacity-45 grayscale',
          )}
        />
        {label && (
          <span
            className={cn(
              'absolute top-2 left-2 rounded-sm px-1.5 py-0.5 text-[0.7rem] font-semibold shadow-sm',
              labelColor(f),
            )}
          >
            {label}
          </span>
        )}
        {f.status === 'downloading' && (
          <span className="absolute inset-x-0 bottom-0">
            <Progress value={f.pagesRead} total={f.pagesTotal} />
          </span>
        )}
      </a>
      <p className="text-muted-foreground mt-1 flex items-center gap-1.5 text-xs">
        {retailer && <RetailerLogo r={retailer} className="size-4" />}
        <span className="truncate">{f.retailerName}</span>
      </p>
      <p className="line-clamp-2 text-sm leading-snug font-medium">
        {calmTitle(f.title ?? f.retailerName)}
      </p>
      {until && !f.expired && <p className="text-muted-foreground text-xs">fino al {until}</p>}
      {action && (
        <Button
          size="xs"
          variant="outline"
          className="justify-self-start"
          aria-label={`${ACTION_LABEL[action]}: ${f.retailerName}, ${f.title ?? ''}`}
          onClick={run}
        >
          {ACTION_LABEL[action]}
        </Button>
      )}
    </li>
  );
}

const byShop = (a: SavedFlyer, b: SavedFlyer) =>
  a.retailerName.localeCompare(b.retailerName, 'it') ||
  (a.title ?? '').localeCompare(b.title ?? '', 'it');

export function VolantiniTab() {
  const { flyers } = useVolantini();
  const [filter, setFilter] = useState<Filter>('all');
  const data = flyers.data;
  if (!data) return <p className="text-muted-foreground">Caricamento…</p>;
  const idle = toDownload(data.flyers);
  const counts = new Map(FILTERS.map((x) => [x.key, data.flyers.filter(x.test).length]));
  const test = FILTERS.find((x) => x.key === filter)?.test ?? (() => true);
  const shown = data.flyers.filter(test).sort(byShop);
  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <fieldset className="flex flex-wrap gap-2">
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
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="sm"
            disabled={!flyers.canScan || flyers.scanning}
            onClick={flyers.scan}
          >
            <RefreshCw className={cn(flyers.scanning && 'animate-spin')} /> Cerca volantini nuovi
          </Button>
          {idle.length > 0 && (
            <Button size="sm" onClick={() => flyers.download(idle)}>
              Leggi i {idle.length} nuovi
            </Button>
          )}
        </div>
      </div>
      <QueueBar data={data} flyers={flyers} />
      <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {shown.map((f) => (
          <FlyerCard key={f.id} f={f} flyers={flyers} />
        ))}
      </ul>
    </div>
  );
}
