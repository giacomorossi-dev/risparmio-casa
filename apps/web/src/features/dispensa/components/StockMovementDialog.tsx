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
import { cheapestOption, type DispensaProduct } from '../lib/stock.ts';
import { useDispensa } from '../lib/useDispensa.tsx';

const todayIso = () => new Date().toISOString().slice(0, 10);

const NONE = '__none__';

export function StockMovementDialog({
  product,
  type,
  open,
  onOpenChange,
  lastStoreId,
  onStoreUsed,
}: {
  product: DispensaProduct;
  type: 'add' | 'remove';
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lastStoreId?: string | undefined;
  onStoreUsed?: ((storeId: string) => void) | undefined;
}) {
  const { stores, addMovement } = useDispensa();
  const qtyId = useId();
  const dateId = useId();

  const [quantity, setQuantity] = useState(1);
  const [date, setDate] = useState(todayIso);
  const [storeId, setStoreId] = useState(lastStoreId ?? NONE);
  const [optionId, setOptionId] = useState(() => cheapestOption(product.options)?.id ?? NONE);
  const [busy, setBusy] = useState(false);

  const isAdd = type === 'add';

  // Base UI Select: `items` (valore→etichetta) fa mostrare l'etichetta nel trigger.
  const storeItems: Record<string, string> = {
    [NONE]: 'Nessuno',
    ...Object.fromEntries(stores.map((s) => [s.id, s.name])),
  };
  const optionItems: Record<string, string> = {
    [NONE]: 'Nessuna',
    ...Object.fromEntries(
      product.options.map((o) => [
        o.id,
        [o.brand, o.packagePrice != null ? `${o.packagePrice.toFixed(2)} €` : null]
          .filter(Boolean)
          .join(' · ') || 'Opzione',
      ]),
    ),
  };

  const submit = async () => {
    if (quantity <= 0) return;
    setBusy(true);
    await addMovement(product.id, {
      type,
      quantity,
      occurredAt: new Date(date).toISOString(),
      ...(storeId !== NONE && { storeId }),
      ...(isAdd && optionId !== NONE && { optionId }),
    });
    if (storeId !== NONE) onStoreUsed?.(storeId);
    setBusy(false);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isAdd ? 'Aggiungi scorta' : 'Rimuovi scorta'} · {product.name}
          </DialogTitle>
          <DialogDescription>
            {isAdd
              ? 'Registra un carico: quantità, data e dove l’hai comprato.'
              : 'Registra un consumo: quantità e data.'}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor={qtyId}>Quantità (pezzi)</Label>
              <Input
                id={qtyId}
                type="number"
                min={1}
                step={1}
                value={Number.isFinite(quantity) ? quantity : ''}
                onChange={(e) => setQuantity(Math.floor(Number(e.target.value)))}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={dateId}>Data</Label>
              <Input
                id={dateId}
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>

          <div className="grid gap-1.5">
            <Label>Negozio {isAdd ? '' : '(opzionale)'}</Label>
            <Select items={storeItems} value={storeId} onValueChange={(v) => setStoreId(v ?? NONE)}>
              <SelectTrigger className="w-full">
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

          {isAdd && product.options.length > 0 && (
            <div className="grid gap-1.5">
              <Label>Opzione acquistata (opzionale)</Label>
              <Select
                items={optionItems}
                value={optionId}
                onValueChange={(v) => setOptionId(v ?? NONE)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Nessuna" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Nessuna</SelectItem>
                  {product.options.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {[o.brand, o.packagePrice != null ? `${o.packagePrice.toFixed(2)} €` : null]
                        .filter(Boolean)
                        .join(' · ') || 'Opzione'}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Annulla
          </Button>
          <Button onClick={submit} disabled={busy || quantity <= 0}>
            {isAdd ? 'Aggiungi' : 'Rimuovi'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
