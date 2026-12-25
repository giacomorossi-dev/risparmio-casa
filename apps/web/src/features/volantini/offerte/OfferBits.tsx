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

/**
 * Il campo di "Altro…": Invio o uscire salvano, Esc rimette quella salvata.
 * `byKey` dice se si è usato Invio o Esc (il fuoco resta lì) o se si è usciti.
 */
function QuantityField({
  label,
  saved,
  focus,
  onSave,
  onDone,
}: {
  label: string;
  saved: number;
  /** Appena aperto da "Altro…": il campo prende il fuoco. */
  focus: boolean;
  onSave: (q: number, byKey: boolean) => void;
  onDone: (byKey: boolean) => void;
}) {
  const [text, setText] = useState(comma(saved));
  const [invalid, setInvalid] = useState(false);
  // Un'altra quantità salvata (anche da un'altra scheda): il campo riparte da lì.
  const [shown, setShown] = useState(saved);
  if (shown !== saved) {
    setShown(saved);
    setText(comma(saved));
    setInvalid(false);
  }
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (focus) ref.current?.select();
  }, [focus]);
  const cancel = (byKey: boolean) => {
    setText(comma(saved));
    setInvalid(false);
    onDone(byKey);
  };
  const commit = (byKey: boolean) => {
    const q = parseQuantity(text);
    if (q === null) return setInvalid(true);
    setInvalid(false);
    onSave(q, byKey);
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
        if (e.key !== 'Enter' && e.key !== 'Escape') return;
        // Il tasto non va oltre: il fuoco può passare al menu, che altrimenti si aprirebbe.
        e.preventDefault();
        if (e.key === 'Enter') commit(true);
        else cancel(true);
      }}
      // Uscendo con un valore sbagliato non si salva: torna quello di prima.
      onBlur={() => (parseQuantity(text) === null ? cancel(false) : commit(false))}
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
  // Dal campo al menu con Invio o Esc, e da Aggiungi (che sparisce) al menu: il fuoco
  // passa al menu, non si perde. Dalla × (che sparisce) torna su Aggiungi.
  const menu = useRef<HTMLButtonElement>(null);
  const focusMenu = useRef(false);
  const add = useRef<HTMLButtonElement>(null);
  const focusAdd = useRef(false);
  useEffect(() => {
    if (focusMenu.current && menu.current) {
      focusMenu.current = false;
      menu.current.focus();
    }
    if (focusAdd.current && add.current) {
      focusAdd.current = false;
      add.current.focus();
    }
  });
  const what = `${row.productName} da ${row.flyerName}`;
  if (quantity === null)
    return (
      <Button
        ref={add}
        size={size}
        variant="outline"
        onClick={() => {
          focusMenu.current = true;
          shopping.toggle(row);
        }}
        className={cn(size === 'sm' ? 'min-w-26' : 'min-w-22', 'justify-start')}
      >
        <Plus />
        Aggiungi
        <span className="sr-only"> {what}</span>
      </Button>
    );
  const key = itemKey(row);
  const label = `Quantità di ${what}`;
  // Il campo resta per le quantità che il menu non ha, ma non riprende il fuoco.
  const done = (next: number, byKey: boolean) => {
    setTyping(false);
    if (byKey && inMenu(next)) focusMenu.current = true;
  };
  const save = (q: number, byKey: boolean) => {
    if (q !== quantity) shopping.setQuantity(key, q);
    done(q, byKey);
  };
  return (
    <span className="inline-flex items-center gap-1">
      {typing || !inMenu(quantity) ? (
        <QuantityField
          label={label}
          saved={quantity}
          focus={typing}
          onSave={save}
          onDone={(byKey) => done(quantity, byKey)}
        />
      ) : (
        <Select
          items={QUANTITY_ITEMS}
          value={String(quantity)}
          onValueChange={(v) => {
            if (v === OTHER) setTyping(true);
            else if (v) save(Number(v), false);
          }}
        >
          <SelectTrigger ref={menu} aria-label={label} size="sm" className="w-16 tabular-nums">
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
        onClick={() => {
          focusAdd.current = true;
          shopping.toggle(row);
        }}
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
