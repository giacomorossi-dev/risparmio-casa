// L'intestazione di Volantini: il titolo, i volantini attivi, la località, la
// coda al lavoro e, dal tablet in su, il ventaglio delle copertine.

import { Spinner } from '@rc/ui/components/spinner';
import { cn } from '@rc/ui/lib/utils';
import { Link } from '@tanstack/react-router';
import { Layers } from 'lucide-react';
import { type CSSProperties, useRef, useState } from 'react';

import { useVolantini } from '../lib/useVolantini.tsx';
import { LocationPicker } from './LocationPicker.tsx';
import { DISPLAY } from './Price.tsx';

/**
 * "Lettura 12/52, 3 in coda": sempre in vista mentre la coda lavora, anche su
 * volantini che qui non si vedono (un'altra località, insegne tolte dai preset).
 */
function QueueStatus({ onOpen }: { onOpen: () => void }) {
  const { flyers } = useVolantini();
  const activity = flyers.data?.activity;
  if (!activity) return null;
  const { reading, waiting } = activity;
  if (!reading && waiting === 0) return null;
  return (
    <button
      type="button"
      onClick={onOpen}
      className="bg-accent text-accent-foreground focus-visible:ring-ring inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm outline-none focus-visible:ring-2"
    >
      <Spinner />
      {reading ? `Lettura ${reading.pagesRead}/${reading.pagesTotal ?? '?'}` : 'In attesa'}
      {waiting > 0 && `, ${waiting} in coda`}
    </button>
  );
}

const MAX_COVERS = 7;

/** Le copertine dei volantini attivi, una per insegna, aperte a ventaglio. */
function CoverFan({ onOpen }: { onOpen: () => void }) {
  const { flyers } = useVolantini();
  const active = (flyers.data?.flyers ?? []).filter(
    (f) => !f.expired && !(f.status === 'downloaded' && f.skippedFromPage !== null),
  );
  const covers = active
    .filter((f, i, all) => all.findIndex((x) => x.retailerName === f.retailerName) === i)
    .slice(0, MAX_COVERS);
  if (covers.length === 0) return null;
  const style = {
    width: `${4.25 + (covers.length - 1) * 2.1}rem`,
    '--mezzo': (covers.length - 1) / 2,
  } as CSSProperties;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={active.length === 1 ? 'Vedi il volantino' : `Vedi i ${active.length} volantini`}
      className="vl-fan focus-visible:ring-ring hidden shrink-0 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-offset-4 md:block"
      style={style}
    >
      {covers.map((f, i) => (
        <img key={f.id} src={f.imageUrl} alt="" style={{ '--i': i } as CSSProperties} />
      ))}
    </button>
  );
}

export function VolantiniHeader({ onOpenFlyers }: { onOpenFlyers: () => void }) {
  const { ready, place, setPlace, flyers } = useVolantini();
  const [locationOpen, setLocationOpen] = useState(false);
  const locationTrigger = useRef<HTMLButtonElement>(null);
  const live = (flyers.data?.flyers ?? []).filter((f) => !f.expired).length;
  return (
    // Relative: il pannello della località si apre sotto l'intestazione.
    <header className="relative flex items-end justify-between gap-6">
      <div className="grid gap-3">
        <h1 className={cn(DISPLAY, 'text-5xl leading-[0.9] font-bold tracking-tight sm:text-6xl')}>
          Volantini
        </h1>
        <div className="text-muted-foreground flex min-h-8 flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          {flyers.data && (
            <span>
              {live} volantin{live === 1 ? 'o' : 'i'} attiv{live === 1 ? 'o' : 'i'}
            </span>
          )}
          {/* Solo con lo stato caricato: prima la località non è ancora quella salvata. */}
          {ready && (
            <LocationPicker
              place={place}
              onChange={setPlace}
              open={locationOpen}
              onOpenChange={setLocationOpen}
              triggerRef={locationTrigger}
            />
          )}
          <Link
            to="/volantini/preset"
            className="focus-visible:ring-ring/50 inline-flex items-center gap-1.5 rounded-md underline-offset-4 outline-none hover:underline focus-visible:ring-3"
          >
            <Layers className="size-4" /> Preset
          </Link>
          <QueueStatus onOpen={onOpenFlyers} />
        </div>
      </div>
      <CoverFan onOpen={onOpenFlyers} />
      {/* Oscura la pagina ma non l'intestazione, come dc. */}
      {ready && locationOpen && (
        <div
          aria-hidden
          onClick={() => {
            setLocationOpen(false);
            locationTrigger.current?.focus();
          }}
          className="fixed inset-0 z-40 bg-black/40"
        />
      )}
    </header>
  );
}
