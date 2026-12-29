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
import { useDispensa } from '../lib/useDispensa.tsx';

const todayIso = () => new Date().toISOString().slice(0, 10);

const NONE = '__none__';

const piecesText = (n: number) => (n === 1 ? '= 1 pezzo' : `= ${n} pezzi`);

/**
 * Il carico di una marca a pezzi: quale confezione, quante, quando e dove. Una confezione di
 * più pezzi (il pacco da 6) li aggiunge tutti; il negozio di partenza è quello della
 * confezione, se no l'ultimo usato.
 */
export function StockMovementDialog({
  product,
  open,
  onOpenChange,
  lastStoreId,
  onStoreUsed,
}: {
  product: DispensaProduct;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lastStoreId?: string | undefined;
  onStoreUsed?: ((storeId: string) => void) | undefined;
}) {
  const { stores, addMovement } = useDispensa();
  const packLabelId = useId();
  const qtyId = useId();
  const piecesId = useId();
  const dateId = useId();
  const storeLabelId = useId();

  const storeName = (id: string | null) => stores.find((s) => s.id === id)?.name ?? null;
  const storeOf = (packId: string) =>
    product.packs.find((p) => p.id === packId)?.storeId ?? lastStoreId ?? NONE;

  const [packId, setPackId] = useState(product.packs[0]?.id ?? NONE);
  const [quantity, setQuantity] = useState(1);
  const [date, setDate] = useState(todayIso);
  const [storeId, setStoreId] = useState(() => storeOf(packId));
  // Il negozio segue la confezione finché non lo si sceglie a mano.
  const [storeChosen, setStoreChosen] = useState(false);
  const [busy, setBusy] = useState(false);

  const pack = product.packs.find((p) => p.id === packId);
  const pieces = Number.isFinite(quantity) && quantity > 0 ? quantity * (pack?.pieces ?? 1) : 0;

  // Base UI Select: `items` (valore→etichetta) fa mostrare l'etichetta nel trigger.
  const packItems: Record<string, string> = Object.fromEntries(
    product.packs.map((p) => [p.id, packLabel(p, storeName(p.storeId))]),
  );
  const storeItems: Record<string, string> = {
    [NONE]: 'Nessuno',
    ...Object.fromEntries(stores.map((s) => [s.id, s.name])),
  };

  const choosePack = (id: string) => {
    setPackId(id);
    if (!storeChosen) setStoreId(storeOf(id));
  };

  const submit = async () => {
    if (pieces <= 0) return;
    setBusy(true);
    await addMovement(product.id, {
      type: 'add',
      quantity: pieces,
      occurredAt: new Date(date).toISOString(),
      ...(storeId !== NONE && { storeId }),
    });
    if (storeId !== NONE) onStoreUsed?.(storeId);
    setBusy(false);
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
            <Select items={packItems} value={packId} onValueChange={(v) => v && choosePack(v)}>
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
            <Label id={storeLabelId}>Negozio</Label>
            <Select
              items={storeItems}
              value={storeId}
              onValueChange={(v) => {
                setStoreId(v ?? NONE);
                setStoreChosen(true);
              }}
            >
              <SelectTrigger className="w-full" aria-labelledby={storeLabelId}>
                <SelectValue placeholder="Nessuno" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Nessuno</SelectItem>
                {stores.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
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
