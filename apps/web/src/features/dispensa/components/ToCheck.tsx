// «Da controllare»: le voci a occhio mai controllate o non controllate da più di 3
// settimane, coi livelli a portata di clic e «Va bene così», che conferma il livello.
// Il riquadro c'è sempre: vuoto, dice che è tutto a posto.
import { Button } from '@rc/ui/components/button';
import { useEffect, useId, useRef } from 'react';

import { type DispensaProduct, needsCheck } from '../lib/stock.ts';
import { useDispensa } from '../lib/useDispensa.tsx';
import { LevelButtons } from './LevelButtons.tsx';

export function ToCheck({ products }: { products: readonly DispensaProduct[] }) {
  const { updateProduct } = useDispensa();
  const headingId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const now = new Date();
  const due = products
    .filter((p) => needsCheck(p, now))
    .sort((a, b) => a.name.localeCompare(b.name, 'it'));

  // Una voce controllata esce dall'elenco: il fuoco va sulla voce che ne prende il posto,
  // o sul titolo se non ce n'è.
  const leaving = useRef<number | null>(null);
  useEffect(() => {
    const index = leaving.current;
    if (index === null) return;
    leaving.current = null;
    const rows = list.current?.querySelectorAll<HTMLElement>('[data-row]') ?? [];
    const next = rows[Math.min(index, rows.length - 1)];
    (next?.querySelector<HTMLElement>('button') ?? heading.current)?.focus();
  }, [due.length]);

  const check = (index: number, id: string, level: number) => {
    leaving.current = index;
    void updateProduct(id, { level });
  };

  return (
    <section aria-labelledby={headingId} className="bg-card grid gap-3 rounded-xl border p-4">
      <div className="grid gap-1">
        <h2 id={headingId} ref={heading} tabIndex={-1} className="font-semibold outline-none">
          Da controllare
        </h2>
        <p className="text-muted-foreground text-sm">
          Le voci a occhio che non guardi da più di 3 settimane: quanto ne resta?
        </p>
      </div>
      {due.length === 0 ? (
        <p className="text-sm">Tutto a posto: niente da controllare.</p>
      ) : (
        <ul ref={list} className="grid gap-3">
          {due.map((p, i) => (
            <li key={p.id} data-row className="flex flex-wrap items-center justify-between gap-2">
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
