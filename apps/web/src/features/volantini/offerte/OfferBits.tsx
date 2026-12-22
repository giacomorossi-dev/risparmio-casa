// I pezzi di una riga delle Offerte, uguali in tabella e sul telefono.

import {
  isExpired,
  itemKey,
  type Purchase,
  parseQuantity,
  priceChange,
  type RowData,
} from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import { Input } from '@rc/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@rc/ui/components/select';
import { cn } from '@rc/ui/lib/utils';
import { Plus, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { dayMonth } from '../lib/dates.ts';
import { comma, euro } from '../lib/price.ts';
import { useVolantini } from '../lib/useVolantini.tsx';

const MENU = ['1', '2', '3', '4', '5'];
const OTHER = 'altro';
const QUANTITY_ITEMS = [
  ...MENU.map((v) => ({ value: v, label: v })),
  { value: OTHER, label: 'Altro…' },
];
/** Le quantità che il menu sa mostrare; le altre stanno nel campo. */
const inMenu = (q: number) => Number.isInteger(q) && q >= 1 && q <= 5;

/** Il campo di "Altro…": Invio o uscire salvano, Esc rimette quella salvata. */
function QuantityField({
  label,
  saved,
  focus,
  onSave,
  onDone,
}: {
  label: string;
  saved: number;
  focus: boolean;
  onSave: (q: number) => void;
  onDone: () => void;
}) {
  const [text, setText] = useState(comma(saved));
  const [invalid, setInvalid] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focus) ref.current?.select();
  }, [focus]);
  const cancel = () => {
    setText(comma(saved));
    setInvalid(false);
    onDone();
  };
  const commit = () => {
    const q = parseQuantity(text);
    if (q === null) return setInvalid(true);
    setInvalid(false);
    onSave(q);
  };
  return (
    <Input
      ref={ref}
      aria-label={label}
      aria-invalid={invalid || undefined}
      inputMode="decimal"
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        setInvalid(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') commit();
        if (e.key === 'Escape') cancel();
      }}
      // Uscendo con un valore sbagliato non si salva: torna quello di prima.
      onBlur={() => (parseQuantity(text) === null ? cancel() : commit())}
      className="h-7 w-16 px-2 text-sm tabular-nums"
    />
  );
}

/**
 * Aggiungi alla lista della spesa (1 pezzo). In lista: quanti prenderne, dal
 * menu da 1 a 5 o con "Altro…" dal campo, e la ✕ per toglierlo.
 */
export function AddToList({ row, size = 'sm' }: { row: RowData; size?: 'sm' | 'xs' }) {
  const { shopping } = useVolantini();
  const quantity = shopping.quantity(row);
  const [typing, setTyping] = useState(false);
  const what = `${row.productName} da ${row.flyerName}`;
  if (quantity === null)
    return (
      <Button
        size={size}
        variant="outline"
        onClick={() => shopping.toggle(row)}
        className={cn(size === 'sm' ? 'min-w-26' : 'min-w-22', 'justify-start')}
      >
        <Plus />
        Aggiungi
        <span className="sr-only"> {what}</span>
      </Button>
    );
  const key = itemKey(row);
  const label = `Quantità di ${what}`;
  const save = (q: number) => {
    if (q !== quantity) shopping.setQuantity(key, q);
    if (inMenu(q)) setTyping(false);
  };
  return (
    <span className="inline-flex items-center gap-1">
      {typing || !inMenu(quantity) ? (
        <QuantityField
          // Un'altra quantità salvata (anche da un'altra scheda) riparte da lì.
          key={quantity}
          label={label}
          saved={quantity}
          focus={typing}
          onSave={save}
          onDone={() => setTyping(false)}
        />
      ) : (
        <Select
          items={QUANTITY_ITEMS}
          value={String(quantity)}
          onValueChange={(v) => {
            if (v === OTHER) setTyping(true);
            else if (v) save(Number(v));
          }}
        >
          <SelectTrigger aria-label={label} size="sm" className="w-16 tabular-nums">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {QUANTITY_ITEMS.map((q) => (
              <SelectItem key={q.value} value={q.value}>
                {q.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      <Button
        variant="ghost"
        size={size === 'sm' ? 'icon-sm' : 'icon-xs'}
        aria-label={`Togli ${what} dalla lista`}
        onClick={() => shopping.toggle(row)}
      >
        <X />
      </Button>
    </span>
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
