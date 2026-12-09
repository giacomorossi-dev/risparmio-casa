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

import { type DispensaOption, type DispensaProduct, unitPrice } from '../lib/stock.ts';
import { useDispensa } from '../lib/useDispensa.tsx';

const NONE = '__none__';
const QUALITIES = [1, 2, 3] as const;

export function OptionDialog({
  product,
  option,
  open,
  onOpenChange,
}: {
  product: DispensaProduct;
  /** opzione esistente da modificare, oppure undefined per crearne una nuova */
  option?: DispensaOption | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { stores, addOption, updateOption } = useDispensa();
  const brandId = useId();
  const qtyId = useId();
  const priceId = useId();
  const noteId = useId();

  const [brand, setBrand] = useState(option?.brand ?? '');
  const [storeId, setStoreId] = useState(option?.storeId ?? NONE);
  const [packageQty, setPackageQty] = useState<number>(option?.packageQty ?? 1);
  const [packagePrice, setPackagePrice] = useState<number | ''>(option?.packagePrice ?? '');
  const [quality, setQuality] = useState(option?.quality ? String(option.quality) : NONE);
  const [note, setNote] = useState(option?.note ?? '');
  const [busy, setBusy] = useState(false);

  const storeItems: Record<string, string> = {
    [NONE]: 'Nessuno',
    ...Object.fromEntries(stores.map((s) => [s.id, s.name])),
  };
  const qualityItems: Record<string, string> = {
    [NONE]: '—',
    ...Object.fromEntries(QUALITIES.map((q) => [String(q), '⭐'.repeat(q)])),
  };

  const livePrice =
    packagePrice !== '' && packageQty > 0
      ? unitPrice({ packagePrice: Number(packagePrice), packageQty })
      : null;

  const submit = async () => {
    if (!packageQty || packageQty <= 0) return;
    setBusy(true);
    const body = {
      packageQty,
      ...(brand.trim() && { brand: brand.trim() }),
      ...(storeId !== NONE && { storeId }),
      ...(packagePrice !== '' && { packagePrice: Number(packagePrice) }),
      ...(quality !== NONE && { quality: Number(quality) }),
      ...(note.trim() && { note: note.trim() }),
    };
    if (option) await updateOption(product.id, option.id, body);
    else await addOption(product.id, body);
    setBusy(false);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{option ? 'Modifica opzione' : 'Nuova opzione'}</DialogTitle>
          <DialogDescription>
            Marca, negozio e confezione. Il prezzo unitario ({product.unit}) è calcolato in
            automatico.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor={brandId}>Marca</Label>
            <Input id={brandId} value={brand} onChange={(e) => setBrand(e.target.value)} />
          </div>

          <div className="grid gap-1.5">
            <Label>Negozio</Label>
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

          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-1.5">
              <Label htmlFor={qtyId}>Qtà/conf. ({product.unit})</Label>
              <Input
                id={qtyId}
                type="number"
                min={0}
                step="any"
                value={Number.isFinite(packageQty) ? packageQty : ''}
                onChange={(e) => setPackageQty(Number(e.target.value))}
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={priceId}>Prezzo conf. (€)</Label>
              <Input
                id={priceId}
                type="number"
                min={0}
                step="any"
                value={packagePrice}
                onChange={(e) =>
                  setPackagePrice(e.target.value === '' ? '' : Number(e.target.value))
                }
              />
            </div>
          </div>

          <div className="flex items-center justify-between rounded-md bg-muted px-3 py-2 text-sm">
            <span className="text-muted-foreground">Prezzo unitario</span>
            <span className="font-semibold tabular-nums">
              {livePrice !== null ? `${livePrice.toFixed(2)} €/${product.unit}` : '—'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-1.5">
              <Label>Qualità</Label>
              <Select
                items={qualityItems}
                value={quality}
                onValueChange={(v) => setQuality(v ?? NONE)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="—" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>—</SelectItem>
                  {QUALITIES.map((q) => (
                    <SelectItem key={q} value={String(q)}>
                      {'⭐'.repeat(q)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor={noteId}>Note</Label>
              <Input id={noteId} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Annulla
          </Button>
          <Button onClick={submit} disabled={busy || !packageQty || packageQty <= 0}>
            Salva
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
