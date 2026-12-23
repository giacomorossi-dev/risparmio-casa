// Due riquadri: a sinistra un elenco di gruppi col loro numero, a destra quello
// scelto. Sotto `lg` uno alla volta: l'elenco, poi il gruppo al suo posto, con
// il ritorno all'elenco. Il gruppo scelto sta nell'indirizzo (`?gruppo=`): da
// `lg` senza scelta, o se quella scelta sparisce, si vede il primo. Li usano le
// Offerte (prodotti, insegne, categorie) e la scheda Volantini (insegne).

import { Button } from '@rc/ui/components/button';
import { cn } from '@rc/ui/lib/utils';
import { ArrowLeft, ChevronRight } from 'lucide-react';
import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import { chosenSection } from '../lib/offerTable.ts';
import { useWide } from '../lib/useWide.ts';
import { DISPLAY } from './Price.tsx';

const FOCUS = 'focus-visible:ring-ring rounded-sm outline-none focus-visible:ring-2';

/** Come scegliere un gruppo: sostituendo l'indirizzo o aggiungendo un passo alla cronologia. */
export type GroupNavigation = 'push' | 'replace';

export interface PaneItem {
  key: string;
  /** Il nome nell'elenco. */
  title: string;
  /** Sotto il nome, piccolo e chiaro: per esempio i preset del prodotto. */
  note?: string | undefined;
  /** Logo, icona o segno prima del nome. */
  mark?: ReactNode;
  count: number;
  /** Dopo il numero, per i lettori di schermo: " offerte", " volantini". */
  unit: string;
  /** Dopo il numero: segni come un errore o una lettura in corso. */
  after?: ReactNode;
}

/** Come si mostra il gruppo scelto: accanto all'elenco (`onBack` null) o al suo posto. */
export interface DetailPane {
  onBack: (() => void) | null;
  /** Vero se il gruppo l'ha appena aperto un tocco nell'elenco: il titolo prende il fuoco. */
  focusTitle?: RefObject<boolean>;
}

function GroupList({
  label,
  items,
  chosen,
  onChoose,
  opens = false,
  returnTo = null,
  className,
}: {
  label: string;
  items: readonly PaneItem[];
  chosen: string | undefined;
  onChoose: (key: string) => void;
  /** Toccare apre il gruppo al posto dell'elenco: lo dice la freccia. */
  opens?: boolean;
  /** Il gruppo da cui si torna: il fuoco ci ritorna, e con lui lo schermo. */
  returnTo?: string | null;
  className?: string;
}) {
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  useEffect(() => {
    if (returnTo === null) return;
    // Dopo che il router ha rimesso lo scorrimento della pagina.
    const frame = requestAnimationFrame(() => buttons.current.get(returnTo)?.focus());
    return () => cancelAnimationFrame(frame);
  }, [returnTo]);
  return (
    <nav aria-label={label} className={className}>
      {/* Una colonna che non si allarga: un nome lunghissimo si accorcia. */}
      <ul className="grid grid-cols-1 gap-0.5">
        {items.map((item) => {
          const current = item.key === chosen;
          return (
            <li key={item.key}>
              <button
                type="button"
                ref={(b) => {
                  if (b) buttons.current.set(item.key, b);
                  else buttons.current.delete(item.key);
                }}
                aria-current={current || undefined}
                onClick={() => onChoose(item.key)}
                className={cn(
                  'flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm',
                  FOCUS,
                  current
                    ? 'bg-accent text-accent-foreground font-medium'
                    : 'hover:bg-muted text-foreground',
                )}
              >
                {item.mark}
                <span className="grid min-w-0 flex-1">
                  <span className="truncate first-letter:uppercase">{item.title}</span>
                  {item.note && (
                    <span
                      className={cn(
                        'truncate text-xs font-normal',
                        current ? 'text-accent-foreground/75' : 'text-muted-foreground',
                      )}
                    >
                      {item.note}
                    </span>
                  )}
                </span>
                <span
                  className={cn(
                    'shrink-0 text-xs tabular-nums',
                    item.count === 0 && !current && 'text-muted-foreground',
                  )}
                >
                  {item.count}
                  <span className="sr-only">{item.unit}</span>
                </span>
                {item.after}
                {opens && <ChevronRight aria-hidden className="text-muted-foreground size-4" />}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/**
 * La testata del gruppo scelto: il ritorno all'elenco (quando sta al suo posto, con `tools`
 * accanto), poi il titolo e il numero. Il `<section aria-labelledby={id}>` lo mette chi la usa.
 */
export function PaneHeader({
  id,
  title,
  mark,
  count,
  label,
  backLabel,
  onBack,
  focusTitle,
  tools,
}: {
  id: string;
  title: string;
  mark?: ReactNode;
  count: string;
  /** Il nome dell'elenco, sul pulsante del ritorno: "Prodotti". */
  label: string;
  /** Il nome del ritorno per i lettori di schermo: "Torna ai prodotti". */
  backLabel: string;
  onBack: (() => void) | null;
  focusTitle?: RefObject<boolean> | undefined;
  tools?: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  // Aperto dall'elenco: chi usa la tastiera o un lettore di schermo parte dal titolo. Non
  // quando ricompare da solo (un filtro tolto mentre si scrive, lo schermo che si stringe).
  useEffect(() => {
    if (!focusTitle?.current) return;
    focusTitle.current = false;
    heading.current?.focus();
  }, [focusTitle]);
  return (
    <>
      {onBack && (
        <div className="flex items-center justify-between gap-3">
          <Button
            variant="ghost"
            size="sm"
            className="-ml-2.5"
            aria-label={backLabel}
            onClick={onBack}
          >
            <ArrowLeft />
            {label}
          </Button>
          {tools}
        </div>
      )}
      <div className="border-foreground flex items-center gap-3 border-b-2 pb-1">
        <h3
          id={id}
          ref={heading}
          tabIndex={-1}
          className={cn(
            DISPLAY,
            'flex min-w-0 items-center gap-2 text-[1.6rem] leading-none font-bold outline-none',
          )}
        >
          {mark}
          <span className="inline-block truncate first-letter:uppercase">{title}</span>
        </h3>
        <span className="text-muted-foreground ml-auto shrink-0 text-sm">{count}</span>
      </div>
    </>
  );
}

export function GroupPanes({
  items,
  label,
  group,
  onGroup,
  onBack,
  detail,
}: {
  items: readonly PaneItem[];
  /** Il nome dell'elenco: "Prodotti", "Negozi". */
  label: string;
  /** Il gruppo nell'indirizzo, se c'è. */
  group: string | undefined;
  onGroup: (key: string, how: GroupNavigation) => void;
  /** Dal gruppo all'elenco (sotto `lg`). */
  onBack: () => void;
  detail: (key: string, pane: DetailPane) => ReactNode;
}) {
  const twoPanes = useWide('lg');
  // L'ultimo gruppo aperto dall'elenco, per tornarci.
  const [opened, setOpened] = useState<string | null>(null);
  const tapped = useRef(false);
  if (twoPanes) {
    const chosen = chosenSection(items, group);
    return (
      <div className="grid grid-cols-[15rem_minmax(0,1fr)] items-start gap-8">
        <GroupList
          label={label}
          items={items}
          chosen={chosen?.key}
          onChoose={(key) => onGroup(key, 'replace')}
          className="sticky top-28 max-h-[calc(100dvh-8rem)] overflow-y-auto pt-1"
        />
        {chosen && detail(chosen.key, { onBack: null })}
      </div>
    );
  }
  const chosen = items.find((i) => i.key === group);
  return chosen ? (
    detail(chosen.key, { onBack, focusTitle: tapped })
  ) : (
    <GroupList
      label={label}
      items={items}
      chosen={undefined}
      onChoose={(key) => {
        setOpened(key);
        tapped.current = true;
        onGroup(key, 'push');
      }}
      opens
      returnTo={opened}
      className="[&_button]:py-3"
    />
  );
}
