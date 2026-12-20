// Prototipo provvisorio del nuovo flusso di Volantini, con i dati veri.
// Le pagine attuali (/volantini) restano com'erano.

import '@fontsource-variable/inter';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '../features/volantini/prova/prova.css';

import { Spinner } from '@rc/ui/components/spinner';
import { cn } from '@rc/ui/lib/utils';
import { createFileRoute } from '@tanstack/react-router';
import {
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';

import { LocationPicker } from '../features/volantini/components/LocationPicker.tsx';
import { useVolantini, VolantiniProvider } from '../features/volantini/lib/useVolantini.tsx';
import { ListaTab } from '../features/volantini/prova/ListaTab.tsx';
import { Offerte } from '../features/volantini/prova/Offerte.tsx';
import { PresetEditor } from '../features/volantini/prova/PresetEditor.tsx';
import { DISPLAY, TEMA } from '../features/volantini/prova/Prezzo.tsx';
import { VolantiniTab } from '../features/volantini/prova/VolantiniTab.tsx';

export const Route = createFileRoute('/prova-volantini')({
  head: () => ({ meta: [{ title: 'Prova · Volantini · Risparmio Casa' }] }),
  component: ProvaPage,
});

type Tab = 'offerte' | 'volantini' | 'lista';
const TABS: Tab[] = ['offerte', 'volantini', 'lista'];

function ProvaPage() {
  return (
    <div className={TEMA} style={{ fontFamily: "'Inter Variable', system-ui, sans-serif" }}>
      <VolantiniProvider>
        <ProvaFrame />
      </VolantiniProvider>
    </div>
  );
}

/** "Lettura 12/52, 3 in coda": sempre in vista, porta alla scheda Volantini. */
function QueueStatus({ onOpen }: { onOpen: () => void }) {
  const { flyers } = useVolantini();
  const list = flyers.data?.flyers ?? [];
  const reading = list.find((f) => f.status === 'downloading');
  const waiting = list.filter((f) => f.status === 'queued').length;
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

/** Le copertine dei volantini attivi, una per insegna, aperte a ventaglio. */
function Ventaglio({ onOpen }: { onOpen: () => void }) {
  const { flyers } = useVolantini();
  const active = (flyers.data?.flyers ?? []).filter(
    (f) => !f.expired && !(f.status === 'downloaded' && f.skippedFromPage !== null),
  );
  const covers = active
    .filter((f, i, all) => all.findIndex((x) => x.retailerName === f.retailerName) === i)
    .slice(0, 7);
  if (covers.length === 0) return null;
  const style = {
    width: `${4.25 + (covers.length - 1) * 2.1}rem`,
    '--mezzo': (covers.length - 1) / 2,
  } as CSSProperties;
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={`Vedi i ${active.length} volantini`}
      className="prova-ventaglio focus-visible:ring-ring hidden shrink-0 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-offset-4 sm:block"
      style={style}
    >
      {covers.map((f, i) => (
        <img key={f.id} src={f.imageUrl} alt="" style={{ '--i': i } as CSSProperties} />
      ))}
    </button>
  );
}

/** Il numero della lista: salta quando si aggiunge qualcosa, non al caricamento. */
function ListCount({ count }: { count: number }) {
  const previous = useRef(count);
  const [bumps, setBumps] = useState(0);
  useEffect(() => {
    if (count > previous.current) setBumps((n) => n + 1);
    previous.current = count;
  }, [count]);
  if (count === 0) return null;
  return (
    <span
      key={bumps}
      className={cn(
        'bg-primary text-primary-foreground inline-grid min-w-5 place-items-center rounded-full px-1.5 font-sans text-xs font-semibold tabular-nums',
        bumps > 0 && 'prova-salto',
      )}
    >
      {count}
    </span>
  );
}

function Tabs({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  const { shopping, flyers } = useVolantini();
  const read = flyers.data?.flyers.filter((f) => f.status === 'downloaded' && !f.expired).length;
  // Frecce sinistra e destra tra le schede, come vuole il ruolo tablist.
  const onKey = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length] ?? tab;
    onChange(next);
    document.getElementById(`prova-tab-${next}`)?.focus();
  };
  const label: Record<Tab, ReactNode> = {
    offerte: 'Offerte',
    volantini: (
      <>
        Volantini
        {read !== undefined && (
          <span className="text-muted-foreground font-sans text-xs font-medium tabular-nums">
            {read}
          </span>
        )}
      </>
    ),
    lista: (
      <>
        Lista della spesa
        <ListCount count={shopping.toBuy} />
      </>
    ),
  };
  return (
    <div role="tablist" aria-label="Volantini" className="flex gap-6 border-b" onKeyDown={onKey}>
      {TABS.map((t) => (
        <button
          key={t}
          id={`prova-tab-${t}`}
          type="button"
          role="tab"
          aria-selected={t === tab}
          aria-controls="prova-panel"
          tabIndex={t === tab ? 0 : -1}
          onClick={() => onChange(t)}
          className={cn(
            DISPLAY,
            'focus-visible:ring-ring -mb-px inline-flex items-center gap-2 rounded-t-sm border-b-[3px] pt-1 pb-2 text-xl font-semibold outline-none focus-visible:ring-2',
            t === tab
              ? 'border-primary text-foreground'
              : 'text-muted-foreground hover:text-foreground border-transparent',
          )}
        >
          {label[t]}
        </button>
      ))}
    </div>
  );
}

function ProvaFrame() {
  const { ready, loadError, save, place, setPlace, flyers } = useVolantini();
  const [tab, setTab] = useState<Tab>('offerte');
  const [editor, setEditor] = useState<{ open: boolean; presetId: string | null }>({
    open: false,
    presetId: null,
  });
  const [locationOpen, setLocationOpen] = useState(false);
  const locationTrigger = useRef<HTMLButtonElement>(null);
  const live = (flyers.data?.flyers ?? []).filter((f) => !f.expired).length;
  return (
    <div className="grid gap-8">
      <header className="grid gap-6">
        <div className="flex items-end justify-between gap-6">
          <div className="grid gap-3">
            <h1
              className={cn(DISPLAY, 'text-5xl leading-[0.9] font-bold tracking-tight sm:text-6xl')}
            >
              Volantini
            </h1>
            <div className="text-muted-foreground flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              {flyers.data && <span>{live} volantini attivi</span>}
              {ready && (
                <LocationPicker
                  place={place}
                  onChange={setPlace}
                  open={locationOpen}
                  onOpenChange={setLocationOpen}
                  triggerRef={locationTrigger}
                />
              )}
              <QueueStatus onOpen={() => setTab('volantini')} />
            </div>
          </div>
          <Ventaglio onOpen={() => setTab('volantini')} />
        </div>
        <Tabs tab={tab} onChange={setTab} />
      </header>
      {loadError && <p className="text-destructive text-sm">{loadError}</p>}
      {save.error && <p className="text-destructive text-sm">{save.error}</p>}
      <div id="prova-panel" role="tabpanel" aria-labelledby={`prova-tab-${tab}`}>
        {!ready ? (
          <p className="text-muted-foreground">Caricamento…</p>
        ) : tab === 'offerte' ? (
          <Offerte
            onEditPreset={(id) => setEditor({ open: true, presetId: id })}
            onNewPreset={() => setEditor({ open: true, presetId: null })}
            onGoToFlyers={() => setTab('volantini')}
          />
        ) : tab === 'volantini' ? (
          <VolantiniTab />
        ) : (
          <ListaTab onGoToOffers={() => setTab('offerte')} />
        )}
      </div>
      <PresetEditor
        open={editor.open}
        presetId={editor.presetId}
        onClose={() => setEditor({ open: false, presetId: editor.presetId })}
      />
    </div>
  );
}
