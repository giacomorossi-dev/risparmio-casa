// La pagina del prodotto («Nuovo prodotto» / «Modifica prodotto»): una riga del foglio, in
// tre riquadri. Obbligatorio solo il nome; quantità e prezzo si leggono come li scrive una
// persona («0,94», «2,97 €»). Dove andare dopo «Salva» o «Annulla» lo decide la pagina.
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@rc/ui/components/alert-dialog';
import { Button } from '@rc/ui/components/button';
import { ButtonGroup } from '@rc/ui/components/button-group';
import { Card, CardContent, CardHeader } from '@rc/ui/components/card';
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
import { useBlocker } from '@tanstack/react-router';
import { type ReactNode, useId, useRef, useState } from 'react';
import { BackLink } from '../../../components/BackLink.tsx';
import { parseNumber } from '../../../lib/calc/parse.ts';
import { initialDraft, type PhotoDraft, photoChange, productPhotoSrc } from '../lib/photo.ts';
import { type DispensaProduct, productLabel, productTitle } from '../lib/stock.ts';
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

/** Marca, nome e confezione come scritti: l'avviso dopo «Salva» li ripete. */
function writtenLabel(name: string, brand: string, packageQty: number | null, unit: string) {
  return productLabel({
    name: name.trim(),
    brand: brand.trim() || null,
    packageQty: Number.isNaN(packageQty) ? null : packageQty,
    unit: unit.trim() || null,
  });
}

/** I campi come li tiene la pagina: testi, scelte e id. */
type Fields = Record<string, string | null>;

/** Qualcosa da salvare: un campo cambiato, la foto cambiata o ancora in lettura. */
function isDirty(
  fields: Fields,
  start: Fields,
  photo: PhotoDraft,
  hadPhoto: boolean,
  readingPhoto: boolean,
) {
  if (readingPhoto || photoChange(photo, hadPhoto) !== undefined) return true;
  return Object.keys(fields).some((key) => fields[key] !== start[key]);
}

/** Un riquadro della pagina: titolo (h2) e i suoi campi. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <h2 className="text-lg leading-tight font-semibold">{title}</h2>
      </CardHeader>
      <CardContent className="grid gap-4">{children}</CardContent>
    </Card>
  );
}

export interface ProductFormDone {
  /** L'id del prodotto salvato; `null` con «Annulla». */
  saved: string | null;
  /** Marca, nome e confezione salvati (per l'avviso); con «Annulla» quelli scritti. */
  label: string | null;
}

export function ProductForm({
  product,
  onDone,
}: {
  /** Assente: un prodotto nuovo. */
  product?: DispensaProduct | undefined;
  onDone: (outcome: ProductFormDone) => void;
}) {
  const titleId = useId();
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
  // La foto nella pagina adesso, anche dopo un'attesa: Salva manda questa.
  const photoRef = useRef(photo);
  const setPhoto = (draft: PhotoDraft) => {
    photoRef.current = draft;
    setPhotoState(draft);
  };
  // La foto che si sta ancora leggendo: Salva la aspetta, così non si perde.
  const reading = useRef<Promise<void> | null>(null);
  const [readingPhoto, setReadingPhoto] = useState(false);
  const onReading = (job: Promise<void>) => {
    reading.current = job;
    setReadingPhoto(true);
    const done = () => {
      if (reading.current === job) setReadingPhoto(false);
    };
    job.then(done, done);
  };

  // Modifiche non salvate: un campo o la foto diversi da come la pagina li ha aperti.
  // Uscendo da un'altra parte si chiede; ricaricando o chiudendo avvisa il browser.
  const fields = {
    name,
    brand,
    qtyText,
    unit,
    priceText,
    storeId,
    choice,
    sectionId,
    tracking,
    note,
  };
  const [start] = useState(fields);
  const dirty = useRef(false);
  dirty.current = isDirty(fields, start, photo, !!product?.imageUrl, readingPhoto);
  const blocker = useBlocker({
    shouldBlockFn: () => dirty.current,
    enableBeforeUnload: () => dirty.current,
    withResolver: true,
  });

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

  const label = writtenLabel(name, brand, packageQty, unit);

  const submit = async () => {
    if (!valid || busy) return;
    let saved: string | null = null;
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
      const { result, id } = await saveProduct(
        product?.id,
        body,
        photoChange(photoRef.current, !!product?.imageUrl),
      );
      // Non salvato: la pagina resta coi dati scritti, e lo dice.
      if (result === 'failed') {
        setFailed(true);
        return;
      }
      if (result === 'photo-failed') {
        toast.error('Prodotto salvato, ma la foto non è stata caricata.');
      }
      saved = id;
    } finally {
      setBusy(false);
    }
    onDone({ saved, label });
  };

  return (
    <section aria-labelledby={titleId} className="grid gap-8">
      <div className="grid justify-items-start gap-4">
        <BackLink to="/dispensa">Torna alla Dispensa</BackLink>
        <div className="grid gap-2">
          <h1 id={titleId} className="text-3xl leading-tight font-bold tracking-tight">
            {product ? productTitle(product) : 'Nuovo prodotto'}
          </h1>
          <p className="text-muted-foreground max-w-prose">
            Una riga del foglio: serve solo il nome, il resto quando lo sai.
          </p>
        </div>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Section title="Il prodotto">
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

          <PhotoField draft={photo} onChange={setPhoto} onReading={onReading} />
        </Section>

        <div className="grid gap-6">
          <Section title="Confezione e prezzo">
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
          </Section>

          <Section title="In dispensa">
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
          </Section>
        </div>
      </div>

      <div className="bg-background sticky bottom-0 z-10 grid gap-2 border-t py-4">
        {failed && (
          <p role="alert" className="text-destructive text-sm">
            Prodotto non salvato: controlla che l’app sia avviata e riprova.
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="outline"
            onClick={() => onDone({ saved: null, label: null })}
            disabled={busy}
          >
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
        </div>
      </div>

      <AlertDialog
        open={blocker.status === 'blocked'}
        onOpenChange={(open) => {
          if (!open) blocker.reset?.();
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Uscire senza salvare?</AlertDialogTitle>
            <AlertDialogDescription>
              Le modifiche a questo prodotto si perdono.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Resta</AlertDialogCancel>
            <Button onClick={() => blocker.proceed?.()}>Esci senza salvare</Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
