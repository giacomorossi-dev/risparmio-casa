import { Button } from '@rc/ui/components/button';
import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

import { theNumber } from '../../../lib/words.ts';
import { type HistoryEntry, SHOWN_ENTRIES } from './entries.ts';
import { useHistory } from './store.ts';
import { whenText } from './when.ts';

// Lo storico sotto un'utilità, nella pagina e nella finestra. Sta fuori dal corpo
// dell'utilità (che si rimonta a ogni voce riaperta), così il fuoco resta sulla voce.

const LABELS: Record<string, { title: string; noun: string }> = {
  'confronta-prezzi': { title: 'Confronti fatti', noun: 'confronti' },
  calcolatrice: { title: 'Conti fatti', noun: 'conti' },
};
const DEFAULT_LABELS = { title: 'Calcoli fatti', noun: 'calcoli' };

export function ToolHistory({
  slug,
  onRestore,
  level = 3,
}: {
  slug: string;
  onRestore: (entry: HistoryEntry) => void;
  /** 2 nella pagina (sotto il titolo dell'utilità), 3 nella finestra. */
  level?: 2 | 3;
}) {
  const { entries, remove } = useHistory(slug);
  const [all, setAll] = useState(false);
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLUListElement>(null);
  /** Dopo una ×: l'id della voce da prendere col fuoco, '' per il titolo. */
  const focusNext = useRef<string | null>(null);
  const { title, noun } = LABELS[slug] ?? DEFAULT_LABELS;
  const shown = all ? entries : entries.slice(0, SHOWN_ENTRIES);
  const now = Date.now();
  const Heading = level === 2 ? 'h2' : 'h3';

  useEffect(() => {
    const target = focusNext.current;
    if (target === null) return;
    focusNext.current = null;
    if (target === '') heading.current?.focus();
    else list.current?.querySelector<HTMLElement>(`[data-entry="${target}"]`)?.focus();
  });

  return (
    <section aria-labelledby={`${id}-title`} className="flex flex-col gap-2">
      <Heading
        id={`${id}-title`}
        ref={heading}
        tabIndex={-1}
        className="text-sm font-medium outline-none"
      >
        {title}
      </Heading>
      {entries.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Ancora nessuno: i calcoli che fai restano qui.
        </p>
      ) : (
        <ul ref={list} aria-labelledby={`${id}-title`} className="flex flex-col gap-1">
          {shown.map((entry) => {
            const when = whenText(entry.at, now);
            return (
              <li key={entry.id} className="flex items-start gap-1">
                <button
                  type="button"
                  data-entry={entry.id}
                  aria-label={`Rimetti i numeri: ${[entry.result, entry.detail, when].filter(Boolean).join(' · ')}`}
                  className="hover:bg-muted focus-visible:ring-ring/50 flex min-w-0 flex-1 flex-col gap-1 rounded-md px-2 py-1 text-left text-sm outline-none focus-visible:ring-3"
                  onClick={() => onRestore(entry)}
                >
                  <strong className="tabular-nums">{entry.result}</strong>
                  {entry.detail && (
                    <span className="text-muted-foreground text-xs tabular-nums">
                      {entry.detail}
                    </span>
                  )}
                  <span className="text-muted-foreground text-xs">{when}</span>
                </button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Togli dallo storico: ${entry.result}`}
                  onClick={() => {
                    const at = entries.findIndex((e) => e.id === entry.id);
                    const next = entries[at + 1] ?? entries[at - 1];
                    focusNext.current = next ? next.id : '';
                    remove(entry.id);
                  }}
                >
                  <X />
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {entries.length > SHOWN_ENTRIES && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="self-start"
          onClick={() => setAll((a) => !a)}
        >
          {all ? 'Mostra meno' : `Mostra tutti ${theNumber(entries.length)} ${noun}`}
        </Button>
      )}
    </section>
  );
}
