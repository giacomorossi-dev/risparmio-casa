// I pezzi di una riga delle Offerte, uguali in tabella e sul telefono.

import { isExpired, type Purchase, priceChange, type RowData } from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import { cn } from '@rc/ui/lib/utils';
import { Check, Plus } from 'lucide-react';

import { dayMonth } from '../lib/dates.ts';
import { euro } from '../lib/price.ts';
import { useVolantini } from '../lib/useVolantini.tsx';

/** Aggiungi alla lista della spesa, o togli: il testo dice in che stato è. */
export function AddButton({ row, size = 'sm' }: { row: RowData; size?: 'sm' | 'xs' }) {
  const { shopping } = useVolantini();
  const inList = shopping.has(row);
  return (
    <Button
      size={size}
      variant="outline"
      aria-pressed={inList}
      onClick={() => shopping.toggle(row)}
      className={cn(
        size === 'sm' ? 'min-w-26' : 'min-w-22',
        'justify-start',
        inList &&
          'bg-accent text-accent-foreground hover:bg-accent/70 hover:text-accent-foreground border-transparent',
      )}
    >
      {inList ? <Check /> : <Plus />}
      {inList ? 'In lista' : 'Aggiungi'}
      <span className="sr-only">
        {' '}
        {row.productName} da {row.flyerName}
      </span>
    </Button>
  );
}

/** Quanto costa l'offerta rispetto all'ultima volta che lo si è pagato. */
export function Change({ price, paid }: { price: number; paid: number }) {
  const change = priceChange(price, paid);
  const tone = change.startsWith('+')
    ? 'text-destructive'
    : change.startsWith('−')
      ? 'text-emerald-700 dark:text-emerald-400'
      : 'text-muted-foreground';
  return (
    <span className={cn('text-xs font-semibold tabular-nums', tone)}>
      {change}
      <span className="sr-only"> rispetto all'ultimo acquisto</span>
    </span>
  );
}

/** "Pagato 1,00 € il 10/12 da Conad". */
export const LastPaid = ({ last }: { last: Purchase }) => (
  <span className="text-muted-foreground text-xs">
    Pagato {euro(last.paidPrice)} il {dayMonth(last.day)} da {last.retailerName}
  </span>
);

/** "fino al 24/12" (in tabella, sotto "Fino al", solo "24/12"); in rosso se è già scaduta. */
export function Until({ row, short = false }: { row: RowData; short?: boolean }) {
  const until = dayMonth(row.validUntil);
  if (!until) return null;
  if (isExpired(row.validUntil))
    return <span className="text-destructive">scaduta il {until}</span>;
  return <span>{short ? until : `fino al ${until}`}</span>;
}

/** Un'offerta scaduta non si compra più: in lista aprirebbe subito la chiusura d'obbligo. */
export const canAdd = (row: RowData) => !isExpired(row.validUntil);
