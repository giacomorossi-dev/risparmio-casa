// «Nuovo prodotto» / «Modifica prodotto»: una riga del foglio. Obbligatorio solo il nome;
// quantità e prezzo si leggono come li scrive una persona («0,94», «2,97 €»).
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@rc/ui/components/select';
import { toast } from '@rc/ui/components/sonner';
import { useId, useRef, useState } from 'react';

import { parseNumber } from '../../../lib/calc/parse.ts';
import { initialDraft, type PhotoDraft, photoChange, productPhotoSrc } from '../lib/photo.ts';
import type { DispensaProduct } from '../lib/stock.ts';
import { useDispensa } from '../lib/useDispensa.tsx';
import { PhotoField } from './PhotoField.tsx';

const UNIT_SUGGESTIONS = [
  'Litro',
  'Kilo',
  'Grammo',
  'Lavaggio',
  'Pezzo',
  'Rotolo',
  'Foglio',
  'Confezione',
];

const TRACKING = [
  ['pieces', 'A pezzi'],
  ['level', 'A occhio'],
] as const;

const CHOICES = [
  ['quality', '⭐ Qualità'],
  ['saving', '💸 Risparmio'],
  [null, 'Nessuna'],
] as const;

type Choice = DispensaProduct['choice'];

/** Lo stesso tetto dell'API. */
const MAX_NUMBER = 1_000_000;
const NONE = '__none__';

const QTY_ERROR = 'Scrivi un numero più grande di zero, es. 0,75';
const PRICE_ERROR = 'Scrivi un prezzo, es. 2,97';

/** Vuoto = nessun valore; un numero illeggibile o fuori dai limiti = NaN (sbagliato). */
function readNumber(text: string, inRange: (n: number) => boolean): number | null {
  if (!text.trim()) return null;
  const n = parseNumber(text);
  return Number.isFinite(n) && inRange(n) && n <= MAX_NUMBER ? n : Number.NaN;
}

/** In modifica un campo vuoto si svuota (null); un prodotto nuovo lo omette. */
function productBody<F extends Record<string, unknown>, R extends Record<string, unknown>>(
  fields: F,
  required: R,
  editing: boolean,
) {
  const kept = editing
    ? fields
    : Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== null));
  return { ...required, ...kept };
}

const numberText = (n: number | null) =>
  n === null ? '' : n.toLocaleString('it-IT', { maximumFractionDigits: 4, useGrouping: false });

/** Un campo numerico col suo errore sotto, che compare uscendo dal campo. */
function NumberField({
  label,
  value,
  onChange,
  invalid,
  error,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  invalid: boolean;
  error: string;
  placeholder: string;
}) {
  const id = useId();
  const errorId = useId();
  // Mentre si scrive «0,» non è ancora un numero: l'errore aspetta che si esca dal campo.
  const [touched, setTouched] = useState(false);
  const show = touched && invalid;
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        inputMode="decimal"
        placeholder={placeholder}
        value={value}
        aria-invalid={show || undefined}
        aria-describedby={show ? errorId : undefined}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => setTouched(true)}
      />
      {show && (
        <p id={errorId} className="text-destructive text-xs">
          {error}
        </p>
      )}
    </div>
  );
}

export function ProductDialog({
  product,
  open,
  onOpenChange,
}: {
  product?: DispensaProduct;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { stores, sections, saveProduct } = useDispensa();
  const nameId = useId();
  const brandId = useId();
  const unitId = useId();
  const unitsListId = useId();
  const storeLabelId = useId();
  const sectionLabelId = useId();
  const choiceId = useId();
  const trackingId = useId();
  const noteId = useId();

  const [name, setName] = useState(product?.name ?? '');
  const [brand, setBrand] = useState(product?.brand ?? '');
  const [qtyText, setQtyText] = useState(numberText(product?.packageQty ?? null));
  const [unit, setUnit] = useState(product?.unit ?? '');
  const [priceText, setPriceText] = useState(numberText(product?.packagePrice ?? null));
  const [storeId, setStoreId] = useState(product?.storeId ?? NONE);
  const [choice, setChoice] = useState<Choice>(product?.choice ?? null);
  const [sectionId, setSectionId] = useState(product?.sectionId ?? NONE);
  const [tracking, setTracking] = useState<'pieces' | 'level'>(product?.tracking ?? 'pieces');
  const [note, setNote] = useState(product?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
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

  const packageQty = readNumber(qtyText, (n) => n > 0);
  const packagePrice = readNumber(priceText, (n) => n >= 0);
  const qtyWrong = Number.isNaN(packageQty);
  const priceWrong = Number.isNaN(packagePrice);
  const valid = !!name.trim() && !qtyWrong && !priceWrong;

  // Base UI Select: `items` (valore→etichetta) fa mostrare l'etichetta nel trigger.
  const storeItems: Record<string, string> = {
    [NONE]: 'Nessuno',
    ...Object.fromEntries(stores.map((s) => [s.id, s.name])),
  };
  const sortedSections = [...sections].sort((a, b) => a.name.localeCompare(b.name, 'it'));
  const sectionItems: Record<string, string> = {
    [NONE]: 'Nessuna',
    ...Object.fromEntries(sections.map((s) => [s.id, s.name])),
  };

  const submit = async () => {
    if (!valid || busy) return;
    setBusy(true);
    setFailed(false);
    const body = productBody(
      {
        brand: brand.trim() || null,
        packageQty,
        unit: unit.trim() || null,
        packagePrice,
        storeId: storeId === NONE ? null : storeId,
        choice,
        sectionId: sectionId === NONE ? null : sectionId,
        note: note.trim() || null,
      },
      { name: name.trim(), tracking },
      !!product,
    );
    try {
      await reading.current;
      const result = await saveProduct(
        product?.id,
        body,
        photoChange(photoRef.current, !!product?.imageUrl),
      );
      // Non salvato: la finestra resta aperta coi dati scritti, e lo dice.
      if (result === 'failed') {
        setFailed(true);
        return;
      }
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
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{product ? 'Modifica prodotto' : 'Nuovo prodotto'}</DialogTitle>
          <DialogDescription>
            Una riga del foglio: serve solo il nome, il resto quando lo sai.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <div className="grid gap-2">
            <Label htmlFor={nameId}>Nome</Label>
            <Input
              id={nameId}
              maxLength={120}
              placeholder="es. Detergente piatti"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor={brandId}>Marca</Label>
            <Input
              id={brandId}
              maxLength={120}
              placeholder="es. Svelto"
              value={brand}
              onChange={(e) => setBrand(e.target.value)}
            />
          </div>

          <PhotoField
            draft={photo}
            onChange={setPhoto}
            onReading={(job) => {
              reading.current = job;
            }}
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField
              label="Quantità per confezione"
              placeholder="es. 3"
              value={qtyText}
              onChange={setQtyText}
              invalid={qtyWrong}
              error={QTY_ERROR}
            />
            <div className="grid content-start gap-2">
              <Label htmlFor={unitId}>Unità</Label>
              <Input
                id={unitId}
                list={unitsListId}
                maxLength={40}
                placeholder="es. Litro, Lavaggio…"
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
              />
              <datalist id={unitsListId}>
                {UNIT_SUGGESTIONS.map((u) => (
                  <option key={u} value={u} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <NumberField
              label="Prezzo (€)"
              placeholder="es. 2,97"
              value={priceText}
              onChange={setPriceText}
              invalid={priceWrong}
              error={PRICE_ERROR}
            />
            <div className="grid content-start gap-2">
              <Label id={storeLabelId}>Negozio</Label>
              <Select
                items={storeItems}
                value={storeId}
                onValueChange={(v) => setStoreId(v ?? NONE)}
              >
                <SelectTrigger className="w-full" aria-labelledby={storeLabelId}>
                  <SelectValue />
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

          <div className="grid gap-2">
            <p id={choiceId} className="text-sm leading-none font-medium">
              Qualità o risparmio
            </p>
            <ButtonGroup aria-labelledby={choiceId}>
              {CHOICES.map(([value, label]) => (
                <Button
                  key={label}
                  type="button"
                  variant={choice === value ? 'default' : 'outline'}
                  aria-pressed={choice === value}
                  onClick={() => setChoice(value)}
                >
                  {label}
                </Button>
              ))}
            </ButtonGroup>
          </div>

          <div className="grid gap-2">
            <Label id={sectionLabelId}>Sezione</Label>
            <Select
              items={sectionItems}
              value={sectionId}
              onValueChange={(v) => setSectionId(v ?? NONE)}
            >
              <SelectTrigger className="w-full" aria-labelledby={sectionLabelId}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Nessuna</SelectItem>
                {sortedSections.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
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
                ? 'Conti le confezioni: −1 e +1 nella riga.'
                : 'Basta dire se è finito, poco, medio o tanto.'}
            </p>
          </div>

          <div className="grid gap-2">
            <Label htmlFor={noteId}>Extra</Label>
            <Input
              id={noteId}
              maxLength={240}
              placeholder="es. pacco da 3, in offerta"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </div>
        </div>

        {failed && (
          <p role="alert" className="text-destructive text-sm">
            Prodotto non salvato: controlla che l’app sia avviata e riprova.
          </p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Annulla
          </Button>
          <Button
            onClick={submit}
            disabled={busy || !valid}
            focusableWhenDisabled
            className="aria-disabled:opacity-50"
          >
            Salva
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
