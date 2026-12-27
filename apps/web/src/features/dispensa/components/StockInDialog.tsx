// «Metti in dispensa», dopo «Ho fatto la spesa»: una riga per acquisto, con la voce della
// dispensa in cui va (di partenza quella collegata al prodotto del preset) e cosa le
// succede. Confermando le voci a pezzi ricevono i pezzi, quelle a occhio vanno a Tanto, e
// le scelte restano per le prossime spese. «Salta» chiude senza toccare niente.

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
import { useEffect, useRef, useState } from 'react';

import {
  type Bought,
  type Choice,
  effectText,
  initialChoice,
  piecesOf,
  stockInItems,
} from '../lib/stockIn.ts';
import { useStockIn } from '../lib/useStockIn.ts';

const NONE = 'none';
const NEW = 'new';

const choiceValue = (c: Choice) => (c.kind === 'product' ? c.id : c.kind === 'new' ? NEW : NONE);
const choiceOf = (value: string): Choice =>
  value === NONE
    ? { kind: 'none' }
    : value === NEW
      ? { kind: 'new' }
      : { kind: 'product', id: value };

export function StockInDialog({ bought, onClose }: { bought: Bought[]; onClose: () => void }) {
  const { data, error: loadError, submit } = useStockIn();
  const navigate = useNavigate();
  const [choices, setChoices] = useState<Choice[] | null>(null);
  // Lo stesso per tutti i tentativi: riprovare non raddoppia il carico.
  const [id] = useState(randomId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Il fuoco parte dalla finestra, non da «Salta»: un Invio non butta via il passo.
  const popup = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (data && choices === null)
      setChoices(bought.map((b) => initialChoice(b, data.links, data.products)));
  }, [data, choices, bought]);

  const products = [...(data?.products ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'it'));
  const rows = choices
    ? bought.map((b, i) => ({ bought: b, choice: choices[i] ?? { kind: 'none' as const } }))
    : [];
  const items = stockInItems(rows);

  const confirm = async () => {
    if (busy || items.length === 0) return;
    setBusy(true);
    const result = await submit(id, items);
    setBusy(false);
    if ('error' in result) {
      setError(result.error);
      return;
    }
    onClose();
    const n = result.updated;
    toast(`In dispensa: ${n === 1 ? '1 voce aggiornata' : `${n} voci aggiornate`}.`, {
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
            Scegli dove va ogni acquisto: le voci a pezzi ricevono i pezzi, quelle a occhio vanno a
            Tanto. La scelta resta per le prossime spese.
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
                // biome-ignore lint/suspicious/noArrayIndexKey: gli acquisti della finestra non cambiano; l'indice è la riga.
                <li key={i} className="grid gap-2">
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
                        ...products.map((p) => ({ value: p.id, label: p.name })),
                        { value: NEW, label: `Nuova voce «${b.query.trim() || b.name}»` },
                      ]}
                      value={choiceValue(choice)}
                      onValueChange={(v) =>
                        setChoices((cur) =>
                          cur ? cur.map((c, k) => (k === i ? choiceOf(v ?? NONE) : c)) : cur,
                        )
                      }
                    >
                      <SelectTrigger aria-label={`Dove va «${b.name}»`} className="min-w-48">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE}>Non metterlo</SelectItem>
                        {products.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.name}
                          </SelectItem>
                        ))}
                        <SelectItem value={NEW}>Nuova voce «{b.query.trim() || b.name}»</SelectItem>
                      </SelectContent>
                    </Select>
                    <span className="text-muted-foreground text-xs">
                      {effectText(choice, products, b.quantity)}
                    </span>
                  </div>
                </li>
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
