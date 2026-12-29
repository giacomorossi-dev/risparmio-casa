// «Metti in dispensa», dopo «Ho fatto la spesa»: una riga per acquisto, con la marca e la
// confezione in cui va (di partenza quelle collegate al prodotto del preset) e cosa le
// succede. Confermando le marche a pezzi ricevono i pezzi delle confezioni, i prodotti a
// occhio vanno a Tanto, e le scelte restano per le prossime spese. «Salta» chiude senza
// toccare niente.

import { randomId } from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@rc/ui/components/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@rc/ui/components/select';
import { toast } from '@rc/ui/components/sonner';
import { Spinner } from '@rc/ui/components/spinner';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useId, useRef, useState } from 'react';
import { productLabel } from '../lib/stock.ts';
import {
  type Bought,
  type Choice,
  choiceOf,
  choiceValue,
  dropGone,
  effectText,
  initialChoice,
  namesake,
  newItemName,
  piecesOf,
  stockInItems,
  stockInOptions,
} from '../lib/stockIn.ts';
import { rememberStore, type StoreRef } from '../lib/stores.ts';
import type { PantryProduct } from '../lib/usePantry.ts';
import { useStockIn } from '../lib/useStockIn.ts';

const NONE = choiceValue({ kind: 'none' });
const NEW = choiceValue({ kind: 'new' });

/** Una riga: l'acquisto, il menu della voce in cui va e cosa le succede. */
function StockInRow({
  bought: b,
  choice,
  products,
  onChoose,
}: {
  bought: Bought;
  choice: Choice;
  products: readonly PantryProduct[];
  onChoose: (choice: Choice) => void;
}) {
  const effectId = useId();
  // Una voce con quel nome c'è già: si sceglie quella, non se ne crea un doppione.
  const fresh = namesake(b, products) ? null : `Nuovo prodotto «${newItemName(b)}»`;
  const options = stockInOptions(products);
  return (
    <li className="grid gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <span className="line-clamp-2 font-medium">{b.name}</span>
        <span className="text-muted-foreground shrink-0 text-sm tabular-nums">
          {piecesOf(b.quantity)} ×
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Select
          items={[
            { value: NONE, label: 'Non metterlo' },
            ...options,
            ...(fresh ? [{ value: NEW, label: fresh }] : []),
          ]}
          value={choiceValue(choice)}
          onValueChange={(v) => onChoose(choiceOf(v ?? NONE))}
        >
          <SelectTrigger
            aria-label={`Dove va «${b.name}»`}
            aria-describedby={effectId}
            className="min-w-48"
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NONE}>Non metterlo</SelectItem>
            {options.map((o) => (
              <SelectItem key={o.value} value={o.value}>
                {o.label}
              </SelectItem>
            ))}
            {fresh && <SelectItem value={NEW}>{fresh}</SelectItem>}
          </SelectContent>
        </Select>
        <span id={effectId} className="text-muted-foreground text-xs">
          {effectText(choice, products, b.quantity)}
        </span>
      </div>
    </li>
  );
}

/** «Non c'è più la voce scelta per «X»: scegli di nuovo dove va.» */
const goneText = (names: readonly string[]) =>
  `Non c’è più il prodotto scelto per ${names.map((n) => `«${n}»`).join(', ')}: scegli di nuovo dove va${names.length === 1 ? '' : 'nno'}.`;

export function StockInDialog({
  bought,
  store,
  onClose,
}: {
  bought: Bought[];
  /** l'insegna dello scontrino: va su ogni carico */
  store?: StoreRef | undefined;
  onClose: () => void;
}) {
  const { data, error: loadError, submit, reload } = useStockIn();
  const navigate = useNavigate();
  const [choices, setChoices] = useState<Choice[] | null>(null);
  // Lo stesso per tutti i tentativi: riprovare non raddoppia il carico.
  const [id] = useState(randomId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Il fuoco parte dalla finestra, non da «Salta»: un Invio non butta via il passo.
  const popup = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!data) return;
    if (choices === null) {
      setChoices(bought.map((b) => initialChoice(b, data.links, data.products)));
      return;
    }
    // Una marca scelta è stata cancellata altrove: la scelta torna a «Non metterlo» e lo si
    // dice. Una confezione tolta torna, in silenzio, alla prima della marca.
    const { choices: kept, gone } = dropGone(choices, data.products);
    const same = kept.every((c, i) => choices[i] && choiceValue(c) === choiceValue(choices[i]));
    if (same) return;
    setChoices(kept);
    if (gone.length > 0) setError(goneText(gone.map((i) => bought[i]?.name ?? '')));
  }, [data, choices, bought]);

  const products = [...(data?.products ?? [])].sort((a, b) =>
    productLabel(a).localeCompare(productLabel(b), 'it'),
  );
  const rows = choices
    ? bought.map((b, i) => ({ bought: b, choice: choices[i] ?? { kind: 'none' as const } }))
    : [];
  const items = stockInItems(rows);

  const confirm = async () => {
    if (busy || items.length === 0) return;
    setBusy(true);
    const result = await submit(id, items, store);
    setBusy(false);
    if ('error' in result) {
      setError(result.error);
      // Magari una voce non c'è più: rilette le voci, la sua scelta si rifà.
      reload();
      return;
    }
    if (store) rememberStore(store);
    onClose();
    const n = result.updated;
    toast(`In dispensa: ${n === 1 ? '1 prodotto aggiornato' : `${n} prodotti aggiornati`}.`, {
      action: { label: 'Vedi la dispensa', onClick: () => void navigate({ to: '/dispensa' }) },
    });
  };

  return (
    <Dialog
      open
      // Un clic fuori non la chiude: non si riapre più.
      disablePointerDismissal
      onOpenChange={(open, details) => {
        if (open) return;
        if (busy) details.cancel();
        else onClose();
      }}
    >
      <DialogContent
        ref={popup}
        initialFocus={popup}
        className="flex max-h-[calc(100dvh-2rem)] flex-col outline-none sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle>Metti in dispensa</DialogTitle>
          <DialogDescription>
            Scegli dove va ogni acquisto: i prodotti a pezzi ricevono i pezzi, quelli a occhio vanno
            a Tanto. La scelta resta per le prossime spese.
          </DialogDescription>
        </DialogHeader>
        <div className="-m-1 min-h-0 flex-1 overflow-y-auto p-1">
          {/* Una rilettura fallita dopo, con le scelte già fatte, non le toglie. */}
          {choices === null && loadError !== null ? (
            <p role="alert" className="text-destructive text-sm">
              {loadError}
            </p>
          ) : choices === null ? (
            <p className="text-muted-foreground flex items-center gap-2 text-sm">
              <Spinner /> Leggo la dispensa…
            </p>
          ) : (
            <ul className="grid gap-4">
              {rows.map(({ bought: b, choice }, i) => (
                <StockInRow
                  // biome-ignore lint/suspicious/noArrayIndexKey: gli acquisti della finestra non cambiano; l'indice è la riga.
                  key={i}
                  bought={b}
                  choice={choice}
                  products={products}
                  onChoose={(next) => {
                    setError(null);
                    setChoices((cur) => (cur ? cur.map((c, k) => (k === i ? next : c)) : cur));
                  }}
                />
              ))}
            </ul>
          )}
        </div>
        {error !== null && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}
        <DialogFooter>
          <Button variant="outline" disabled={busy} onClick={onClose}>
            Salta
          </Button>
          <Button
            disabled={busy || items.length === 0}
            focusableWhenDisabled
            className="aria-disabled:opacity-50"
            onClick={() => void confirm()}
          >
            {busy && <Spinner />} Metti in dispensa
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
