// "Ho fatto la spesa": le voci di un'insegna, cosa si è preso, quanto e a che
// prezzo. Confermando le prese diventano acquisti e le altre restano in lista
// (quelle di volantini scaduti escono). Nella chiusura d'obbligo ci sono solo
// le voci scadute e la finestra si chiude soltanto confermando.

import {
  type CloseLine,
  itemKey,
  lineCents,
  parsePaidPrice,
  parseQuantity,
  randomId,
  type ShoppingItem,
} from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import { Checkbox } from '@rc/ui/components/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@rc/ui/components/dialog';
import { Input } from '@rc/ui/components/input';
import { toast } from '@rc/ui/components/sonner';
import { Spinner } from '@rc/ui/components/spinner';
import { cn } from '@rc/ui/lib/utils';
import { useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import type { Bought } from '../../dispensa/lib/stockIn.ts';
import { DISPLAY } from '../components/Price.tsx';
import { comma, euro } from '../lib/price.ts';
import { useVolantini } from '../lib/useVolantini.tsx';

interface Draft {
  key: string;
  item: ShoppingItem;
  taken: boolean;
  quantity: string;
  price: string;
}

const draftOf = (item: ShoppingItem): Draft => ({
  key: itemKey(item),
  item,
  taken: item.purchased,
  quantity: comma(item.quantity),
  price: item.price === null ? '' : item.price.toFixed(2).replace('.', ','),
});

const quantityOf = (d: Draft) => parseQuantity(d.quantity);
const priceOf = (d: Draft) => parsePaidPrice(d.price);

/** La riga come la vuole la chiusura, o null se quantità o prezzo non vanno. */
function lineOf(d: Draft): CloseLine | null {
  if (!d.taken) return { key: d.key, taken: false, quantity: 1, paidPrice: 0 };
  const quantity = quantityOf(d);
  const paidPrice = priceOf(d);
  return quantity === null || paidPrice === null
    ? null
    : { key: d.key, taken: true, quantity, paidPrice };
}

function Line({ draft, onChange }: { draft: Draft; onChange: (d: Draft) => void }) {
  const name = draft.item.productName;
  const badQuantity = draft.taken && quantityOf(draft) === null;
  const badPrice = draft.taken && priceOf(draft) === null;
  return (
    <li className="grid gap-2 border-b border-dashed pb-3 last:border-b-0">
      <div className="flex items-start gap-2">
        <Checkbox
          className="mt-0.5"
          checked={draft.taken}
          aria-label={`Preso: ${name}`}
          onCheckedChange={(taken) => onChange({ ...draft, taken })}
        />
        <span className={cn('text-sm leading-snug', !draft.taken && 'text-muted-foreground')}>
          {name}
        </span>
      </div>
      {draft.taken && (
        <div className="flex flex-wrap items-center gap-2 pl-6 text-sm">
          <Input
            aria-label={`Quantità di ${name}`}
            aria-invalid={badQuantity}
            inputMode="decimal"
            className="w-16 tabular-nums"
            value={draft.quantity}
            onChange={(e) => onChange({ ...draft, quantity: e.target.value })}
          />
          <span aria-hidden>×</span>
          <Input
            aria-label={`Prezzo a pezzo di ${name}`}
            aria-invalid={badPrice}
            inputMode="decimal"
            className="w-20 tabular-nums"
            value={draft.price}
            onChange={(e) => onChange({ ...draft, price: e.target.value })}
          />
          <span className="text-muted-foreground">€</span>
        </div>
      )}
    </li>
  );
}

export function CloseShopDialog({
  shop,
  items,
  forced,
  onDone,
  onCancel,
}: {
  shop: string;
  items: ShoppingItem[];
  forced: boolean;
  /**
   * Chiusa: gli acquisti appena registrati (nessuno nella chiusura d'obbligo), per la
   * dispensa, e l'avviso della spesa, da mostrare quando la finestra della dispensa si chiude.
   */
  onDone: (bought: Bought[], announce: () => void) => void;
  onCancel: () => void;
}) {
  const { purchases } = useVolantini();
  const navigate = useNavigate();
  const [drafts, setDrafts] = useState(() => items.map(draftOf));
  // Lo stesso per tutti i tentativi di questa chiusura: riprovare non duplica gli acquisti.
  const [closingId] = useState(randomId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lines = drafts.map(lineOf);
  const valid = lines.every((l) => l !== null);
  // Senza niente di preso una spesa normale non cambierebbe nulla; quella d'obbligo
  // invece toglie dalla lista le voci scadute.
  const nothingTaken = !forced && !drafts.some((d) => d.taken);
  const total =
    lines.reduce((sum, l) => sum + (l?.taken ? lineCents(l.quantity, l.paidPrice) : 0), 0) / 100;

  const confirm = async () => {
    if (!valid || nothingTaken || busy) return;
    setBusy(true);
    const failure = await purchases.close(
      shop,
      lines.filter((l) => l !== null),
      forced,
      closingId,
    );
    setBusy(false);
    setError(failure);
    if (failure !== null) return;
    // Gli acquisti finiscono in un'altra scheda: l'avviso dice che ci sono e ci porta.
    const taken = lines.filter((l) => l?.taken).length;
    const announce = () =>
      toast(`Spesa da ${shop} registrata: ${taken === 1 ? '1 acquisto' : `${taken} acquisti`}.`, {
        action: {
          label: 'Vedi gli acquisti',
          onClick: () =>
            void navigate({ to: '/volantini', search: { scheda: 'acquisti' }, replace: true }),
        },
      });
    // Gli acquisti di una spesa vera vanno poi in dispensa; quelli d'obbligo sono vecchi, e
    // non hanno avviso: la prossima finestra lo coprirebbe.
    onDone(
      forced
        ? []
        : drafts.flatMap((d, i) => {
            const line = lines[i];
            return line?.taken
              ? [{ name: d.item.productName, query: d.item.query ?? '', quantity: line.quantity }]
              : [];
          }),
      announce,
    );
  };

  return (
    <Dialog
      open
      onOpenChange={(open, details) => {
        if (open) return;
        // La chiusura d'obbligo non si salta: né Escape né un clic fuori.
        if (forced || busy) details.cancel();
        else onCancel();
      }}
    >
      <DialogContent
        showCloseButton={!forced}
        className="flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-md"
      >
        <DialogHeader>
          <DialogTitle className={cn(DISPLAY, 'text-3xl leading-none font-bold')}>
            {forced ? `Volantini scaduti: ${shop}` : `Ho fatto la spesa da ${shop}`}
          </DialogTitle>
          <DialogDescription>
            {forced
              ? 'Questi volantini sono finiti. Segna cosa hai preso: si salva con la data di fine del volantino, il resto esce dalla lista.'
              : 'Segna cosa hai preso, quanti e a che prezzo. Il resto rimane in lista finché il volantino è valido.'}
          </DialogDescription>
        </DialogHeader>
        <form
          id="close-shop"
          className="-mx-4 min-h-0 overflow-y-auto px-4"
          onSubmit={(e) => {
            e.preventDefault();
            e.stopPropagation();
            void confirm();
          }}
        >
          <ul className="grid gap-3">
            {drafts.map((d) => (
              <Line
                key={d.key}
                draft={d}
                onChange={(next) =>
                  setDrafts((prev) => prev.map((p) => (p.key === d.key ? next : p)))
                }
              />
            ))}
          </ul>
        </form>
        <div className="flex items-baseline gap-2 border-t-2 border-dashed pt-3">
          <span className={cn(DISPLAY, 'text-xl font-semibold')}>Speso</span>
          <span aria-hidden className="vl-dots" />
          <span className={cn(DISPLAY, 'text-2xl font-bold tabular-nums')}>{euro(total)}</span>
        </div>
        {nothingTaken && (
          <p className="text-muted-foreground text-sm">Spunta quello che hai preso.</p>
        )}
        {error && (
          <p
            role="alert"
            className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm"
          >
            {error}
          </p>
        )}
        <DialogFooter>
          {!forced && (
            <Button variant="outline" onClick={onCancel} disabled={busy}>
              Annulla
            </Button>
          )}
          <Button type="submit" form="close-shop" disabled={!valid || nothingTaken || busy}>
            {busy && <Spinner />}
            Registra la spesa
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
