import { Button } from '@rc/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@rc/ui/components/dialog';
import { Input } from '@rc/ui/components/input';
import { Label } from '@rc/ui/components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@rc/ui/components/select';
import { useId, useState } from 'react';
import { type DispensaProduct, packLabel, productLabel } from '../lib/stock.ts';
import { readRecentStores, rememberStore, type StoreRef } from '../lib/stores.ts';
import { useDispensa } from '../lib/useDispensa.tsx';
import { StorePicker } from './StorePicker.tsx';

/** Oggi come lo scrive il campo data: la data di casa, non quella di Greenwich. */
const todayIso = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const NONE = '__none__';

const piecesText = (n: number) => (n === 1 ? '= 1 pezzo' : `= ${n} pezzi`);

/**
 * Il carico di una marca a pezzi: quale confezione, quante, quando e dove. Una confezione di
 * più pezzi (il pacco da 6) li aggiunge tutti; il negozio di partenza è l'ultimo usato.
 */
export function StockMovementDialog({
  product,
  open,
  onOpenChange,
}: {
  product: DispensaProduct;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { addMovement } = useDispensa();
  const packLabelId = useId();
  const qtyId = useId();
  const piecesId = useId();
  const dateId = useId();
  const storeId = useId();

  const [packId, setPackId] = useState(product.packs[0]?.id ?? NONE);
  const [quantity, setQuantity] = useState(1);
  const [date, setDate] = useState(todayIso);
  const [store, setStore] = useState<StoreRef | null>(() => readRecentStores()[0] ?? null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const pack = product.packs.find((p) => p.id === packId);
  const pieces = Number.isFinite(quantity) && quantity > 0 ? quantity * (pack?.pieces ?? 1) : 0;

  // Base UI Select: `items` (valore→etichetta) fa mostrare l'etichetta nel trigger.
  const packItems: Record<string, string> = Object.fromEntries(
    product.packs.map((p) => [p.id, packLabel(p)]),
  );

  const submit = async () => {
    if (pieces <= 0) return;
    setBusy(true);
    setFailed(false);
    // Senza data vale oggi (lo decide il server).
    const ok = await addMovement(product.id, {
      type: 'add',
      quantity: pieces,
      ...(date && { occurredAt: new Date(date).toISOString() }),
      ...(store && { store }),
    });
    setBusy(false);
    // Rifiutato: la finestra resta com'era, per riprovare, e il negozio non conta come usato.
    if (!ok) {
      setFailed(true);
      return;
    }
    if (store) rememberStore(store);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Carico di {productLabel(product)}</DialogTitle>
          <DialogDescription>
            Quale confezione, quante, quando e dove le hai comprate.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label id={packLabelId}>Confezione</Label>
            <Select items={packItems} value={packId} onValueChange={(v) => v && setPackId(v)}>
              <SelectTrigger className="w-full" aria-labelledby={packLabelId}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {product.packs.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {packItems[p.id]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="grid content-start gap-2">
              <Label htmlFor={qtyId}>Quante</Label>
              <Input
                id={qtyId}
                type="number"
                min={1}
                step={1}
                aria-describedby={piecesId}
                value={Number.isFinite(quantity) ? quantity : ''}
                onChange={(e) => setQuantity(Math.floor(Number(e.target.value)))}
              />
              <p id={piecesId} aria-live="polite" className="text-muted-foreground text-xs">
                {piecesText(pieces)}
              </p>
            </div>
            <div className="grid content-start gap-2">
              <Label htmlFor={dateId}>Data</Label>
              <Input
                id={dateId}
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor={storeId}>Negozio</Label>
            <StorePicker id={storeId} value={store} onChange={setStore} />
          </div>
          <p role="alert" className="text-destructive text-sm empty:hidden">
            {failed ? 'Il carico non si è salvato: riprova.' : ''}
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Annulla
          </Button>
          <Button onClick={submit} disabled={busy || pieces <= 0}>
            Registra il carico
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
