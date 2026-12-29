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
import { type DispensaProduct, productLabel } from '../lib/stock.ts';
import { useDispensa } from '../lib/useDispensa.tsx';

const todayIso = () => new Date().toISOString().slice(0, 10);

const NONE = '__none__';

/**
 * Il carico di una marca a pezzi: quante confezioni, quando e dove. Una confezione con più
 * pezzi (il pacco da 3) li aggiunge tutti.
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
  const qtyId = useId();
  const dateId = useId();
  const storeLabelId = useId();

  const [quantity, setQuantity] = useState(1);
  const [date, setDate] = useState(todayIso);
  // Di partenza il negozio del prodotto, se no l'ultimo usato in questa visita.
  const [storeId, setStoreId] = useState(product.storeId ?? lastStoreId ?? NONE);
  const [busy, setBusy] = useState(false);

  // Base UI Select: `items` (valore→etichetta) fa mostrare l'etichetta nel trigger.
  const storeItems: Record<string, string> = {
    [NONE]: 'Nessuno',
    ...Object.fromEntries(stores.map((s) => [s.id, s.name])),
  };
  const perPack = product.piecesPerPack ?? 1;
  const pieces = Number.isFinite(quantity) && quantity > 0 ? quantity * perPack : 0;
  const submit = async () => {
    if (quantity <= 0) return;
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
            {perPack > 1
              ? `Quante confezioni, quando e dove le hai comprate: una sono ${perPack} pezzi.`
              : 'Quanti pezzi, quando e dove li hai comprati.'}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label htmlFor={qtyId}>{perPack > 1 ? 'Confezioni' : 'Quantità (pezzi)'}</Label>
              <Input
                id={qtyId}
                type="number"
                min={1}
                step={1}
                value={Number.isFinite(quantity) ? quantity : ''}
                onChange={(e) => setQuantity(Math.floor(Number(e.target.value)))}
              />
              {perPack > 1 && (
                <p aria-live="polite" className="text-muted-foreground text-xs">
                  {pieces === 1 ? '= 1 pezzo' : `= ${pieces} pezzi`}
                </p>
              )}
            </div>
            <div className="grid gap-2">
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
            <Select items={storeItems} value={storeId} onValueChange={(v) => setStoreId(v ?? NONE)}>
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
          <Button onClick={submit} disabled={busy || quantity <= 0}>
            Registra il carico
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
