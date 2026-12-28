import { Button } from '@rc/ui/components/button';
import { ButtonGroup } from '@rc/ui/components/button-group';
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
import { toast } from '@rc/ui/components/sonner';
import { useId, useRef, useState } from 'react';

import { initialDraft, type PhotoDraft, photoChange, productPhotoSrc } from '../lib/photo.ts';
import type { DispensaProduct } from '../lib/stock.ts';
import { useDispensa } from '../lib/useDispensa.tsx';
import { PhotoField } from './PhotoField.tsx';

const UNIT_SUGGESTIONS = ['Litro', 'Kilo', 'Grammo', 'Lavaggio', 'Unità', 'Pezzo', 'Rotolo'];

const TRACKING = [
  ['pieces', 'A pezzi'],
  ['level', 'A occhio'],
] as const;

export function ProductDialog({
  product,
  open,
  onOpenChange,
}: {
  product?: DispensaProduct;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { saveProduct } = useDispensa();
  const nameId = useId();
  const unitId = useId();
  const unitsListId = useId();

  const [name, setName] = useState(product?.name ?? '');
  const [unit, setUnit] = useState(product?.unit ?? '');
  const [tracking, setTracking] = useState<'pieces' | 'level'>(product?.tracking ?? 'pieces');
  const trackingId = useId();
  const [busy, setBusy] = useState(false);
  const [photo, setPhotoState] = useState<PhotoDraft>(() =>
    initialDraft(productPhotoSrc(product?.imageUrl ?? null)),
  );
  // La foto in finestra adesso, anche dopo un'attesa: Salva manda questa.
  const photoRef = useRef(photo);
  const setPhoto = (draft: PhotoDraft) => {
    photoRef.current = draft;
    setPhotoState(draft);
  };
  // La foto che si sta ancora leggendo: Salva la aspetta, così non si perde.
  const reading = useRef<Promise<void> | null>(null);

  const submit = async () => {
    if (!name.trim()) return;
    setBusy(true);
    const body = { name: name.trim(), unit: unit.trim() || null, tracking };
    try {
      await reading.current;
      const result = await saveProduct(
        product?.id,
        body,
        photoChange(photoRef.current, !!product?.imageUrl),
      );
      if (result === 'photo-failed') {
        toast.error('Prodotto salvato, ma la foto non è stata caricata.');
      }
    } finally {
      setBusy(false);
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{product ? 'Modifica prodotto' : 'Nuovo prodotto'}</DialogTitle>
          <DialogDescription>Nome, unità e come la conti.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor={nameId}>Nome</Label>
            <Input id={nameId} value={name} onChange={(e) => setName(e.target.value)} />
          </div>

          <PhotoField
            draft={photo}
            onChange={setPhoto}
            onReading={(job) => {
              reading.current = job;
            }}
          />

          <div className="grid gap-2">
            <Label htmlFor={unitId}>Unità di misura</Label>
            <Input
              id={unitId}
              list={unitsListId}
              placeholder="es. Litro, Kilo, Lavaggio…"
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
            />
            <datalist id={unitsListId}>
              {UNIT_SUGGESTIONS.map((u) => (
                <option key={u} value={u} />
              ))}
            </datalist>
          </div>

          <div className="grid gap-2">
            <p id={trackingId} className="text-sm leading-none font-medium">
              Come la conti
            </p>
            <ButtonGroup aria-labelledby={trackingId}>
              {TRACKING.map(([value, label]) => (
                <Button
                  key={value}
                  type="button"
                  variant={tracking === value ? 'default' : 'outline'}
                  aria-pressed={tracking === value}
                  onClick={() => setTracking(value)}
                >
                  {label}
                </Button>
              ))}
            </ButtonGroup>
            <p className="text-muted-foreground text-xs">
              {tracking === 'pieces'
                ? 'Conti le confezioni: −1 e +1 sulla scheda.'
                : 'Basta dire se è finito, poco, medio o tanto.'}
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Annulla
          </Button>
          <Button onClick={submit} disabled={busy || !name.trim()}>
            Salva
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
