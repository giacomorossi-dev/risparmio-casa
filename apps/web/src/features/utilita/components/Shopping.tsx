import { Badge } from '@rc/ui/components/badge';
import { Button } from '@rc/ui/components/button';
import { Input } from '@rc/ui/components/input';
import { Plus, X } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';

import { evaluate } from '../../../lib/calc/expression.ts';
import {
  type ComparedRow,
  comparePrices,
  type PriceUnit,
  priceChange,
  voucherDeal,
} from '../../../lib/calc/shopping.ts';
import {
  useManualHistory,
  useRestored,
  useToolState,
  useToolSummary,
} from '../history/ToolSession.tsx';
import { eur, NumberField, Result, SelectField, ToolBody, toNum } from './kit.tsx';
import {
  chooseUnit,
  emptyRow,
  entrySummary,
  type PriceRowInput,
  priceRowOf,
  rowsFrom,
  typeQuantity,
  UNIT_OPTIONS,
  unitPriceText,
  verdictText,
} from './qualeConviene.ts';

// Utilità della spesa: quale conviene, calcolatrice, che sconto è, buono spesa.

const pct = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 1 });
/** Il risultato a vista; «negative»: un numero piccolissimo sotto zero non diventa «-0». */
const precise = new Intl.NumberFormat('it-IT', {
  maximumFractionDigits: 4,
  signDisplay: 'negative',
});
/**
 * Per rimettere un risultato nel campo: 12 cifre, così 10/3 e poi ×3 fa ancora 10, e
 * senza punti delle migliaia, che il conto non legge.
 */
const plain = new Intl.NumberFormat('it-IT', {
  maximumSignificantDigits: 12,
  useGrouping: false,
});

const MIN_ROWS = 2;
const MAX_ROWS = 6;
/** Numero, prezzo, quantità, unità, ×: la testata e le righe dei prodotti si allineano. */
const ROW_GRID =
  'grid grid-cols-[1.5rem_minmax(0,1fr)_minmax(0,1fr)_6.25rem_2rem] items-center gap-2';
const SELECT_OPTIONS = UNIT_OPTIONS.map(({ value, label }) => ({ value, label }));
const INITIAL_ROWS: PriceRowInput[] = [emptyRow(1, 'g'), emptyRow(2, 'g')];

function RowNote({
  result,
  winner,
  allEqual,
}: {
  result: ComparedRow | null;
  winner: boolean;
  allEqual: boolean;
}) {
  if (!result) return <span className="text-muted-foreground">—</span>;
  let note = null;
  if (winner && !allEqual) note = <Badge>Il più conveniente</Badge>;
  else if (!winner && result.extraPct !== null)
    note = <span className="text-muted-foreground">{pct.format(result.extraPct)}% in più</span>;
  return (
    <>
      <strong className="tabular-nums">{unitPriceText(result.value, result.per)}</strong>
      {note}
    </>
  );
}

function PriceRowFields({
  index,
  row,
  children,
  canRemove,
  priceRef,
  onPrice,
  onQuantity,
  onUnit,
  onRemove,
}: {
  index: number;
  row: PriceRowInput;
  children: ReactNode;
  canRemove: boolean;
  priceRef: (el: HTMLInputElement | null) => void;
  onPrice: (price: string) => void;
  onQuantity: (quantity: string) => void;
  onUnit: (unit: PriceUnit) => void;
  onRemove: () => void;
}) {
  return (
    <fieldset className="flex min-w-0 flex-col gap-1">
      <legend className="sr-only">Prodotto {index + 1}</legend>
      <div className={ROW_GRID}>
        <span aria-hidden="true" className="text-muted-foreground text-sm font-medium tabular-nums">
          {index + 1}°
        </span>
        <NumberField
          label="Prezzo (€)"
          srOnlyLabel
          value={row.price}
          onChange={onPrice}
          inputRef={priceRef}
        />
        <NumberField
          label="Quantità"
          srOnlyLabel
          value={row.quantity}
          placeholder="4x125 g"
          onChange={onQuantity}
        />
        <SelectField
          label="Unità"
          srOnlyLabel
          value={row.unit}
          options={SELECT_OPTIONS}
          onChange={(unit) => onUnit(unit as PriceUnit)}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className="aria-disabled:opacity-50"
          aria-label={`Togli il prodotto ${index + 1}`}
          disabled={!canRemove}
          focusableWhenDisabled
          onClick={onRemove}
        >
          <X />
        </Button>
      </div>
      <p className="flex flex-wrap items-center gap-2 pl-8 text-sm">{children}</p>
    </fieldset>
  );
}

export function ConfrontaPrezzi() {
  const [rows, setRows] = useToolState('rows', INITIAL_ROWS, rowsFrom);
  const nextId = useRef(Math.max(...rows.map((r) => r.id)) + 1);
  const [added, setAdded] = useState<number | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const priceInputs = useRef(new Map<number, HTMLInputElement>());
  // Un prodotto aggiunto: il fuoco va sul suo prezzo, una volta sola.
  useEffect(() => {
    if (added === null) return;
    priceInputs.current.get(added)?.focus();
    setAdded(null);
  }, [added]);
  const cmp = comparePrices(rows.map(priceRowOf));
  const verdict = verdictText(cmp);
  useToolSummary(entrySummary(rows, cmp));
  return (
    <ToolBody>
      <Result
        value={verdict ?? 'Scrivi prezzo e quantità di almeno due prodotti.'}
        muted={verdict === null}
      />
      <div className="flex flex-col gap-3">
        <div aria-hidden="true" className={`${ROW_GRID} text-muted-foreground text-xs`}>
          <span />
          <span>Prezzo (€)</span>
          <span>Quantità</span>
          <span>Unità</span>
          <span />
        </div>
        {rows.map((row, i) => (
          <PriceRowFields
            key={row.id}
            index={i}
            row={row}
            canRemove={rows.length > MIN_ROWS}
            priceRef={(el) => {
              if (el) priceInputs.current.set(row.id, el);
              else priceInputs.current.delete(row.id);
            }}
            onPrice={(price) =>
              setRows((current) => current.map((r) => (r.id === row.id ? { ...r, price } : r)))
            }
            onQuantity={(quantity) => setRows((current) => typeQuantity(current, row.id, quantity))}
            onUnit={(unit) => setRows((current) => chooseUnit(current, row.id, unit))}
            onRemove={() => {
              setRows((current) => current.filter((r) => r.id !== row.id));
              addButton.current?.focus();
            }}
          >
            <RowNote
              result={cmp.rows[i] ?? null}
              winner={cmp.winners.includes(i)}
              allEqual={cmp.allEqual}
            />
          </PriceRowFields>
        ))}
      </div>
      <Button
        ref={addButton}
        type="button"
        variant="outline"
        size="sm"
        className="self-start aria-disabled:opacity-50"
        disabled={rows.length >= MAX_ROWS}
        focusableWhenDisabled
        onClick={() => {
          const id = nextId.current++;
          setRows((current) => [...current, emptyRow(id, current[0]?.unit ?? 'g')]);
          setAdded(id);
        }}
      >
        <Plus />
        Aggiungi un prodotto
      </Button>
    </ToolBody>
  );
}

export function Calcolatrice() {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [expression, setExpression] = useToolState('expression', '');
  const record = useManualHistory();
  const restored = useRestored();
  const value = evaluate(expression);
  // Riaperto un conto dallo storico, si continua da lì.
  useEffect(() => {
    if (restored) input.current?.focus();
  }, [restored]);
  return (
    <ToolBody>
      <div className="flex flex-col gap-2 text-sm">
        <label htmlFor={`${id}-input`} className="text-muted-foreground">
          Conto
        </label>
        <Input
          ref={input}
          id={`${id}-input`}
          value={expression}
          placeholder="es. 2x1,29 + 3,50"
          autoComplete="off"
          aria-describedby={`${id}-hint`}
          onChange={(e) => setExpression(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter' || value === null) return;
            e.preventDefault();
            record({
              values: { expression: plain.format(value) },
              result: precise.format(value),
              detail: expression.trim(),
            });
            setExpression(plain.format(value));
          }}
        />
        <p id={`${id}-hint`} className="text-muted-foreground text-xs">
          Si usano + − × ÷ (anche x * / :) e le parentesi. Invio tiene il conto.
        </p>
      </div>
      <Result
        label="Risultato"
        value={value === null ? '—' : precise.format(value)}
        muted={value === null}
      />
    </ToolBody>
  );
}

export function CheSconto() {
  const [before, setBefore] = useToolState('before', '');
  const [now, setNow] = useToolState('now', '');
  const [nb, nn] = [toNum(before), toNum(now)];
  const r = Number.isNaN(nb) || Number.isNaN(nn) ? null : priceChange(nb, nn);
  const up = r !== null && r.discountPct < 0;
  return (
    <ToolBody>
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Prezzo prima (€)" value={before} onChange={setBefore} />
        <NumberField label="Prezzo ora (€)" value={now} onChange={setNow} />
      </div>
      <Result
        label={up ? 'Aumento' : 'Sconto'}
        value={r ? `${pct.format(Math.abs(r.discountPct))}%` : '—'}
        muted={!r}
      />
      <Result
        label={up ? 'Spendi in più' : 'Risparmi'}
        value={r ? eur.format(Math.abs(r.saving)) : '—'}
        muted={!r}
      />
    </ToolBody>
  );
}

export function BuonoSpesa() {
  const [threshold, setThreshold] = useToolState('threshold', '');
  const [voucher, setVoucher] = useToolState('voucher', '');
  const [spent, setSpent] = useToolState('spent', '');
  const [nt, nv, ns] = [toNum(threshold), toNum(voucher), toNum(spent)];
  const r =
    Number.isNaN(nt) || Number.isNaN(nv) ? null : voucherDeal(nt, nv, Number.isNaN(ns) ? 0 : ns);
  let missing = '—';
  if (r) missing = r.missing > 0 ? eur.format(r.missing) : 'niente, il buono è tuo';
  return (
    <ToolBody>
      <div className="grid grid-cols-2 gap-2">
        <NumberField label="Spesa minima (€)" value={threshold} onChange={setThreshold} />
        <NumberField label="Valore del buono (€)" value={voucher} onChange={setVoucher} />
      </div>
      <NumberField label="La tua spesa (€)" value={spent} onChange={setSpent} />
      <Result label="Ti mancano" value={missing} muted={!r} />
      <Result label="Sconto reale" value={r ? `${pct.format(r.realPct)}%` : '—'} muted={!r} />
      <p className="text-muted-foreground text-xs">
        Lo sconto reale è il buono diviso la spesa: conviene arrivare alla soglia con cose che
        compreresti comunque.
      </p>
    </ToolBody>
  );
}
