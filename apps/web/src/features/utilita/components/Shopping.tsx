import { Badge } from '@rc/ui/components/badge';
import { Button } from '@rc/ui/components/button';
import { Input } from '@rc/ui/components/input';
import { Plus, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

import { evaluate } from '../../../lib/calc/expression.ts';
import { parseQuantity } from '../../../lib/calc/parse.ts';
import {
  type ComparedRow,
  comparePrices,
  type PriceComparison,
  type PricePer,
  type PriceUnit,
  priceChange,
  voucherDeal,
} from '../../../lib/calc/shopping.ts';
import { eur, NumberField, Result, SelectField, ToolBody, toNum } from './kit.tsx';

// Utilità della spesa: confronta prezzi, calcolatrice, che sconto è, buono spesa.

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

const UNIT_OPTIONS: { value: PriceUnit; label: string }[] = [
  { value: 'g', label: 'g' },
  { value: 'kg', label: 'kg' },
  { value: 'ml', label: 'ml' },
  { value: 'cl', label: 'cl' },
  { value: 'l', label: 'l' },
  { value: 'pz', label: 'pezzi' },
];
const PER_TEXT: Record<PricePer, string> = {
  kg: 'al kg',
  l: 'al litro',
  pz: 'al pezzo',
  lavaggio: 'al lavaggio',
  capsula: 'alla capsula',
  rotolo: 'al rotolo',
  strappo: 'allo strappo',
};
const PER_NAME: Record<PricePer, string> = {
  kg: 'chili',
  l: 'litri',
  pz: 'pezzi',
  lavaggio: 'lavaggi',
  capsula: 'capsule',
  rotolo: 'rotoli',
  strappo: 'strappi',
};
const MIN_ROWS = 2;
const MAX_ROWS = 6;

interface Row {
  id: number;
  price: string;
  quantity: string;
  unit: PriceUnit;
}

const emptyRow = (id: number): Row => ({ id, price: '', quantity: '', unit: 'g' });

function rowOf(row: Row) {
  const price = toNum(row.price);
  const quantity = parseQuantity(row.quantity);
  return Number.isNaN(price) || Number.isNaN(quantity) ? null : { price, quantity, unit: row.unit };
}

function summary(cmp: PriceComparison): string {
  if (cmp.mixed) {
    const pers = [...new Set(cmp.rows.flatMap((r) => (r ? [PER_NAME[r.per]] : [])))];
    const names = `${pers.slice(0, -1).join(', ')} e ${pers.at(-1)}`;
    return `Non si confrontano ${names}: scegli unità dello stesso tipo.`;
  }
  const first = cmp.winners[0] ?? null;
  const best = first === null ? null : cmp.rows[first];
  if (first === null || !best) return '—';
  return `Prodotto ${first + 1}, a ${eur.format(best.value)} ${PER_TEXT[best.per]}`;
}

function RowNote({ result, best }: { result: ComparedRow | null; best: boolean }) {
  if (!result) return <span className="text-muted-foreground">—</span>;
  let note = null;
  if (best) note = <Badge>Il più conveniente</Badge>;
  else if (result.extraPct === 0)
    note = <span className="text-muted-foreground">come il più conveniente</span>;
  else if (result.extraPct !== null)
    note = <span className="text-muted-foreground">{pct.format(result.extraPct)}% in più</span>;
  return (
    <>
      <strong className="tabular-nums">
        {eur.format(result.value)} {PER_TEXT[result.per]}
      </strong>
      {note}
    </>
  );
}

function PriceRowFields({
  index,
  row,
  result,
  best,
  canRemove,
  priceRef,
  onChange,
  onRemove,
}: {
  index: number;
  row: Row;
  result: ComparedRow | null;
  best: boolean;
  canRemove: boolean;
  priceRef: (el: HTMLInputElement | null) => void;
  onChange: (patch: Partial<Row>) => void;
  onRemove: () => void;
}) {
  return (
    <fieldset className="relative flex flex-col gap-2 rounded-lg border p-3">
      <legend className="float-left text-sm font-medium">Prodotto {index + 1}</legend>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        className="absolute top-2 right-2 aria-disabled:opacity-50"
        aria-label={`Togli il prodotto ${index + 1}`}
        disabled={!canRemove}
        focusableWhenDisabled
        onClick={onRemove}
      >
        <X />
      </Button>
      <div className="clear-left grid grid-cols-[1fr_1fr_5.5rem] gap-2">
        <NumberField
          label="Prezzo (€)"
          value={row.price}
          onChange={(price) => onChange({ price })}
          inputRef={priceRef}
        />
        <NumberField
          label="Quantità"
          value={row.quantity}
          placeholder="4x125"
          onChange={(quantity) => onChange({ quantity })}
        />
        <SelectField
          label="Unità"
          value={row.unit}
          options={UNIT_OPTIONS}
          onChange={(unit) => onChange({ unit: unit as PriceUnit })}
        />
      </div>
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <RowNote result={result} best={best} />
      </p>
    </fieldset>
  );
}

export function ConfrontaPrezzi() {
  const nextId = useRef(MIN_ROWS + 1);
  const [rows, setRows] = useState<Row[]>(() => [emptyRow(1), emptyRow(2)]);
  const [added, setAdded] = useState<number | null>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const priceInputs = useRef(new Map<number, HTMLInputElement>());
  // Un prodotto aggiunto: il fuoco va sul suo prezzo, una volta sola.
  useEffect(() => {
    if (added === null) return;
    priceInputs.current.get(added)?.focus();
    setAdded(null);
  }, [added]);
  const cmp = comparePrices(rows.map(rowOf));
  const change = (id: number, patch: Partial<Row>) =>
    setRows((current) => current.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  return (
    <ToolBody>
      {rows.map((row, i) => (
        <PriceRowFields
          key={row.id}
          index={i}
          row={row}
          result={cmp.rows[i] ?? null}
          best={cmp.winners.includes(i)}
          canRemove={rows.length > MIN_ROWS}
          priceRef={(el) => {
            if (el) priceInputs.current.set(row.id, el);
            else priceInputs.current.delete(row.id);
          }}
          onChange={(patch) => change(row.id, patch)}
          onRemove={() => {
            setRows((current) => current.filter((r) => r.id !== row.id));
            addButton.current?.focus();
          }}
        />
      ))}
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
          setRows((current) => [...current, emptyRow(id)]);
          setAdded(id);
        }}
      >
        <Plus />
        Aggiungi un prodotto
      </Button>
      <Result
        label="Conviene"
        value={summary(cmp)}
        muted={cmp.winners.length === 0 && !cmp.mixed}
      />
    </ToolBody>
  );
}

interface Done {
  id: number;
  expression: string;
  value: number;
}

export function Calcolatrice() {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const nextId = useRef(1);
  const [expression, setExpression] = useState('');
  const [done, setDone] = useState<Done[]>([]);
  const value = evaluate(expression);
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
            const entry = { id: nextId.current++, expression: expression.trim(), value };
            setDone((current) => [entry, ...current].slice(0, 10));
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
      <div className="flex flex-col gap-2">
        <h3 id={`${id}-done`} className="text-sm font-medium">
          Conti fatti
        </h3>
        {done.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Ancora nessuno: premi Invio per tenere un conto.
          </p>
        ) : (
          <ul aria-labelledby={`${id}-done`} className="flex flex-col gap-1">
            {done.map((d) => (
              <li key={d.id}>
                <button
                  type="button"
                  className="hover:bg-muted focus-visible:ring-ring/50 w-full rounded-md px-2 py-1 text-left text-sm tabular-nums outline-none focus-visible:ring-3"
                  onClick={() => {
                    setExpression(plain.format(d.value));
                    input.current?.focus();
                  }}
                >
                  {d.expression} = <strong>{precise.format(d.value)}</strong>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </ToolBody>
  );
}

export function CheSconto() {
  const [before, setBefore] = useState('');
  const [now, setNow] = useState('');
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
  const [threshold, setThreshold] = useState('');
  const [voucher, setVoucher] = useState('');
  const [spent, setSpent] = useState('');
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
