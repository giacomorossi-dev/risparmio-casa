import { Input } from '@rc/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@rc/ui/components/select';
import { type ReactNode, type Ref, useId } from 'react';

import { parseNumber } from '../../../lib/calc/parse.ts';
import { useToolField } from '../history/ToolSession.tsx';

// Mattoncini condivisi per le card-utility: shell, campi e formattazione.

export const nf = new Intl.NumberFormat('it-IT', { maximumFractionDigits: 2 });
export const eur = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR' });
/** Formato a cifre significative: evita che le conversioni piccole (es. 1 g → kg)
 *  vengano arrotondate a "0". */
export const nfPrecise = new Intl.NumberFormat('it-IT', { maximumSignificantDigits: 6 });

/** Legge un campo numerico all'italiana («1.234,50 €», «20%»); NaN se vuoto o sbagliato. */
export const toNum = parseNumber;

// Corpo interattivo di un tool, senza chrome: nome/icona/descrizione vivono nel
// catalog ed è la pagina del tool a fornirli (niente duplicazione).
export function ToolBody({ children }: { children: ReactNode }) {
  return <div className="flex flex-col gap-3">{children}</div>;
}

/** Campo numerico etichettato (stato come stringa, virgola ammessa). */
export function NumberField({
  label,
  value,
  onChange,
  placeholder,
  inputRef,
  srOnlyLabel,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  inputRef?: Ref<HTMLInputElement>;
  /** L'etichetta solo per i lettori di schermo (quando una testata la mostra già). */
  srOnlyLabel?: boolean;
}) {
  const id = useId();
  useToolField({ kind: 'input', label, text: value.trim() || null });
  return (
    <div className="flex flex-col gap-2 text-sm">
      <label htmlFor={id} className={srOnlyLabel ? 'sr-only' : 'text-muted-foreground'}>
        {label}
      </label>
      {/* text + inputMode=decimal: la tastiera resta numerica ma si può digitare
          la virgola (type=number la rifiuterebbe); il parsing lo fa toNum. */}
      <Input
        ref={inputRef}
        id={id}
        type="text"
        inputMode="decimal"
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.currentTarget.value)}
      />
    </div>
  );
}

/** Select etichettato (Base UI). */
export function SelectField({
  label,
  value,
  onChange,
  options,
  srOnlyLabel,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
  /** L'etichetta solo per i lettori di schermo (quando una testata la mostra già). */
  srOnlyLabel?: boolean;
}) {
  const id = useId();
  // `items` (valore→etichetta) fa sì che il trigger mostri l'etichetta italiana
  // invece del valore grezzo (id).
  const items = Object.fromEntries(options.map((o) => [o.value, o.label]));
  useToolField({ kind: 'input', label, text: items[value] ?? null });
  return (
    <div className="flex flex-col gap-2 text-sm">
      <label htmlFor={id} className={srOnlyLabel ? 'sr-only' : 'text-muted-foreground'}>
        {label}
      </label>
      <Select
        items={items}
        value={value}
        onValueChange={(v) => {
          if (typeof v === 'string') onChange(v);
        }}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

/** Riga risultato evidenziata. `muted` quando l'input non è ancora valido. */
export function Result({
  label,
  value,
  muted,
}: {
  label?: string;
  value: ReactNode;
  muted?: boolean;
}) {
  const text = typeof value === 'string' || typeof value === 'number' ? String(value) : null;
  useToolField({ kind: 'result', label: label ?? '', text, muted });
  return (
    <div role="status" aria-live="polite" className="bg-muted/50 rounded-lg px-3 py-2 text-sm">
      {label && <span className="text-muted-foreground">{label}: </span>}
      <strong className={`tabular-nums ${muted ? 'text-muted-foreground' : 'text-foreground'}`}>
        {value}
      </strong>
    </div>
  );
}
