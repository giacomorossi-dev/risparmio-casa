// Le schede di Volantini, con le frecce sinistra e destra come vuole il ruolo tablist.

import { cn } from '@rc/ui/lib/utils';
import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState } from 'react';

import { useVolantini } from '../lib/useVolantini.tsx';
import { DISPLAY } from './Price.tsx';

export const TABS = ['offerte', 'volantini', 'lista', 'acquisti'] as const;
export type Tab = (typeof TABS)[number];
export const isTab = (v: unknown): v is Tab => TABS.includes(v as Tab);

export const tabId = (t: Tab) => `vl-tab-${t}`;
export const PANEL_ID = 'vl-panel';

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
        bumps > 0 && 'vl-bump',
      )}
    >
      {count}
    </span>
  );
}

export function VolantiniTabs({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  const { shopping, flyers } = useVolantini();
  // Come il filtro "Letti" della scheda: i saltati perché non spesa non contano.
  const read = flyers.data?.flyers.filter(
    (f) => f.status === 'downloaded' && !f.expired && f.skippedFromPage === null,
  ).length;
  const onKey = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    const next = TABS[(TABS.indexOf(tab) + step + TABS.length) % TABS.length] ?? tab;
    onChange(next);
    document.getElementById(tabId(next))?.focus();
  };
  const label: Record<Tab, ReactNode> = {
    offerte: 'Offerte',
    volantini: (
      <>
        Volantini
        {read !== undefined && (
          <span
            title="Volantini letti"
            className="text-muted-foreground font-sans text-xs font-medium tabular-nums"
          >
            <span aria-hidden="true">{read}</span>
            <span className="sr-only">
              ({read} lett{read === 1 ? 'o' : 'i'})
            </span>
          </span>
        )}
      </>
    ),
    lista: (
      <>
        {/* Sul telefono quattro schede non ci stanno: il nome corto. */}
        <span className="sm:hidden">Lista</span>
        <span className="hidden sm:inline">Lista della spesa</span>
        <ListCount count={shopping.toBuy} />
      </>
    ),
    acquisti: 'Acquisti',
  };
  return (
    <div
      role="tablist"
      aria-label="Volantini"
      // Quattro schede non stanno in un telefono: scorrono. La riga sotto è un'ombra
      // interna, perché un bordo verrebbe tagliato dallo scorrimento.
      className="flex [scrollbar-width:none] gap-x-6 overflow-x-auto shadow-[inset_0_-1px_0_var(--color-border)]"
      onKeyDown={onKey}
    >
      {TABS.map((t) => (
        <button
          key={t}
          id={tabId(t)}
          type="button"
          role="tab"
          aria-selected={t === tab}
          aria-controls={PANEL_ID}
          tabIndex={t === tab ? 0 : -1}
          onClick={() => onChange(t)}
          className={cn(
            DISPLAY,
            'focus-visible:ring-ring inline-flex shrink-0 items-center gap-2 rounded-t-sm border-b-[3px] pt-1 pb-2 text-xl font-semibold outline-none focus-visible:ring-2',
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
