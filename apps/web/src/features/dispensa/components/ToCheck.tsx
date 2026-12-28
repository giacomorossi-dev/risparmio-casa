// «Da controllare»: i prodotti a occhio mai controllati o non controllati da più di 3
// settimane, coi livelli a portata di clic e «Va bene così», che conferma il livello.
// Lo si sceglie in «Mostra», al posto delle categorie: vuoto, dice che è tutto a posto.
import { Button } from '@rc/ui/components/button';
import { useEffect, useId, useRef } from 'react';

import { type DispensaGroup, needsCheck } from '../lib/stock.ts';
import { useDispensa } from '../lib/useDispensa.tsx';
import { useNow } from '../lib/useNow.ts';
import { LevelButtons } from './LevelButtons.tsx';

export function ToCheck({
  groups,
  unread = false,
  searching = false,
}: {
  groups: readonly DispensaGroup[];
  /** La dispensa non si è mai letta: un elenco vuoto non vuol dire tutto a posto. */
  unread?: boolean;
  /** I prodotti sono quelli di una ricerca: vuoto non vuol dire tutto a posto. */
  searching?: boolean;
}) {
  const { updateGroup } = useDispensa();
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const section = useRef<HTMLElement>(null);
  const now = useNow();
  const due = groups
    .filter((g) => needsCheck(g, now))
    .sort((a, b) => a.name.localeCompare(b.name, 'it'));

  // Una voce controllata esce dall'elenco: il fuoco va sulla voce che la seguiva (o, se
  // non ce n'è, su quella prima), o sul titolo se non resta niente. Si guarda per id: le
  // riletture possono togliere più voci insieme, o in un ordine diverso dai clic.
  const leaving = useRef<{ id: string; after: string[] } | null>(null);
  useEffect(() => {
    const left = leaving.current;
    if (!left || due.some((p) => p.id === left.id)) return;
    leaving.current = null;
    // Se nel frattempo il fuoco è andato altrove (una scheda), resta lì.
    const active = document.activeElement;
    if (active && active !== document.body && !section.current?.contains(active)) return;
    const target = left.after.find((id) => due.some((p) => p.id === id));
    const row = target ? section.current?.querySelector(`[data-row="${target}"]`) : null;
    (row?.querySelector<HTMLElement>('button') ?? heading.current)?.focus();
  });

  const check = (index: number, id: string, level: number) => {
    const ids = due.map((p) => p.id);
    leaving.current = { id, after: [...ids.slice(index + 1), ...ids.slice(0, index).reverse()] };
    void updateGroup(id, { level }).then((saved) => {
      // Non salvata: la voce resta, e il fuoco con lei.
      if (!saved && leaving.current?.id === id) leaving.current = null;
    });
  };

  return (
    <section
      ref={section}
      aria-labelledby={headingId}
      className="bg-card grid gap-3 rounded-xl border p-4"
    >
      <div className="grid gap-1">
        <h2
          id={headingId}
          ref={heading}
          tabIndex={-1}
          className="font-hand text-4xl leading-none font-bold outline-none"
        >
          Da controllare
        </h2>
        <p className="text-muted-foreground text-sm">
          I prodotti a occhio che non guardi da più di 3 settimane: quanto ne resta?
        </p>
      </div>
      {unread ? (
        <p className="text-sm">Da rileggere: la dispensa non ha risposto.</p>
      ) : due.length === 0 ? (
        <p className="text-sm">
          {searching
            ? 'Niente da controllare, con questa ricerca.'
            : 'Tutto a posto: niente da controllare.'}
        </p>
      ) : (
        <ul className="grid gap-3">
          {due.map((p, i) => (
            <li
              key={p.id}
              data-row={p.id}
              className="flex flex-wrap items-center justify-between gap-2"
            >
              <span className="font-medium">{p.name}</span>
              <div className="flex flex-wrap items-center gap-2">
                <LevelButtons name={p.name} level={p.level} onChoose={(l) => check(i, p.id, l)} />
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Va bene così: ${p.name}`}
                  disabled={p.level === null}
                  focusableWhenDisabled
                  className="aria-disabled:opacity-50"
                  onClick={() => p.level !== null && check(i, p.id, p.level)}
                >
                  Va bene così
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
