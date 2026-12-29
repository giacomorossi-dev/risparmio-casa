// La pagina della variante («Nuova variante» / «Modifica prodotto»): una riga del foglio,
// in tre riquadri. Obbligatoria solo la voce (il nome, la sezione e il modo stanno lì);
// quantità e prezzo si leggono come li scrive una persona («0,94», «2,97 €»). Dove andare
// dopo «Salva» o «Annulla» lo decide la pagina.
import { Button } from '@rc/ui/components/button';
import { ButtonGroup } from '@rc/ui/components/button-group';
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

import { initialDraft, type PhotoDraft, photoChange, productPhotoSrc } from '../lib/photo.ts';
import { type DispensaProduct, productLabel, productTitle } from '../lib/stock.ts';
import { useDispensa } from '../lib/useDispensa.tsx';
import {
  changed,
  type FormDone,
  FormHeader,
  FormSection,
  LeaveGuard,
  NumberField,
  numberText,
  readNumber,
  SaveBar,
} from './formParts.tsx';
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

const CHOICES = [
  ['quality', '⭐ Qualità'],
  ['saving', '💸 Risparmio'],
  [null, 'Nessuna'],
] as const;

type Choice = DispensaProduct['choice'];

const NONE = '__none__';

const QTY_ERROR = 'Scrivi un numero più grande di zero, es. 0,75';
const PRICE_ERROR = 'Scrivi un prezzo, es. 2,97';
const PACK_ERROR = 'Scrivi un numero intero da 1 a 999, es. 3';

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

/** Marca, nome e confezione come scritti: l'avviso dopo «Salva» li ripete. */
function writtenLabel(
  name: string,
  brand: string,
  variantName: string,
  packageQty: number | null,
  unit: string,
) {
  return productLabel({
    name: name.trim(),
    brand: brand.trim() || null,
    variantName: variantName.trim() || null,
    packageQty: Number.isNaN(packageQty) ? null : packageQty,
    unit: unit.trim() || null,
  });
}

/** Qualcosa da salvare: un campo cambiato, la foto cambiata o ancora in lettura. */
function isDirty(
  fields: Record<string, unknown>,
  start: Record<string, unknown>,
  photo: PhotoDraft,
  hadPhoto: boolean,
  readingPhoto: boolean,
) {
  if (readingPhoto || photoChange(photo, hadPhoto) !== undefined) return true;
  return changed(fields, start);
}

export type ProductFormDone = FormDone;

export function ProductForm({
  product,
  groupId: initialGroupId,
  onDone,
}: {
  /** Assente: una variante nuova. */
  product?: DispensaProduct | undefined;
  /** La voce di partenza di una variante nuova. */
  groupId?: string | undefined;
  onDone: (outcome: ProductFormDone) => void;
}) {
  const titleId = useId();
  const { groups, stores, saveProduct } = useDispensa();
  const groupLabelId = useId();
  const brandId = useId();
  const variantNameId = useId();
  const unitId = useId();
  const unitsListId = useId();
  const storeLabelId = useId();
  const choiceId = useId();
  const noteId = useId();

  const [groupId, setGroupId] = useState(product?.groupId ?? initialGroupId ?? NONE);
  const [brand, setBrand] = useState(product?.brand ?? '');
  const [variantName, setVariantName] = useState(product?.variantName ?? '');
  const [qtyText, setQtyText] = useState(numberText(product?.packageQty ?? null));
  const [unit, setUnit] = useState(product?.unit ?? '');
  const [priceText, setPriceText] = useState(numberText(product?.packagePrice ?? null));
  const [packText, setPackText] = useState(String(product?.piecesPerPack ?? 1));
  const [storeId, setStoreId] = useState(product?.storeId ?? NONE);
  const [choice, setChoice] = useState<Choice>(product?.choice ?? null);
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
  const fields = {
    groupId,
    brand,
    variantName,
    qtyText,
    unit,
    packText,
    priceText,
    storeId,
    choice,
    note,
  };
  const [start] = useState(fields);
  const dirty = isDirty(fields, start, photo, !!product?.imageUrl, readingPhoto);

  const packageQty = readNumber(qtyText, (n) => n > 0);
  const packagePrice = readNumber(priceText, (n) => n >= 0);
  // Vuoto vale 1: una confezione, un pezzo.
  const piecesPerPack = readNumber(packText, (n) => Number.isInteger(n) && n >= 1 && n <= 999);
  const packWrong = Number.isNaN(piecesPerPack);
  const qtyWrong = Number.isNaN(packageQty);
  const priceWrong = Number.isNaN(packagePrice);
  const group = groups.find((g) => g.id === groupId);
  const valid = !!group && !qtyWrong && !priceWrong && !packWrong;

  // Base UI Select: `items` (valore→etichetta) fa mostrare l'etichetta nel trigger.
  const storeItems: Record<string, string> = {
    [NONE]: 'Nessuno',
    ...Object.fromEntries(stores.map((s) => [s.id, s.name])),
  };
  const sortedGroups = [...groups].sort((a, b) => a.name.localeCompare(b.name, 'it'));
  const groupItems: Record<string, string> = {
    [NONE]: 'Scegli il prodotto',
    ...Object.fromEntries(groups.map((g) => [g.id, g.name])),
  };

  const label = writtenLabel(group?.name ?? '', brand, variantName, packageQty, unit);

  const submit = async () => {
    if (!valid || busy) return;
    let saved: string | null = null;
    setBusy(true);
    setFailed(false);
    const body = productBody(
      {
        brand: brand.trim() || null,
        variantName: variantName.trim() || null,
        packageQty,
        piecesPerPack: piecesPerPack ?? 1,
        unit: unit.trim() || null,
        packagePrice,
        storeId: storeId === NONE ? null : storeId,
        choice,
        note: note.trim() || null,
      },
      { groupId },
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
        toast.error('Marca salvata, ma la foto non è stata caricata.');
      }
      saved = id;
    } finally {
      setBusy(false);
    }
    onDone({ saved, label });
  };

  return (
    <section aria-labelledby={titleId} className="grid gap-8">
      <FormHeader titleId={titleId} title={product ? productTitle(product) : 'Nuova marca'}>
        Una marca e una confezione di un prodotto, come una riga del foglio: serve solo il prodotto,
        il resto quando lo sai.
      </FormHeader>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <FormSection title="La marca">
          <div className="grid gap-2">
            <Label id={groupLabelId}>Prodotto</Label>
            <Select items={groupItems} value={groupId} onValueChange={(v) => setGroupId(v ?? NONE)}>
              <SelectTrigger className="w-full" aria-labelledby={groupLabelId}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {sortedGroups.map((g) => (
                  <SelectItem key={g.id} value={g.id}>
                    {g.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-muted-foreground text-xs">
              Quello che ti serve in casa: nome, categoria e come lo conti stanno nel prodotto.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid content-start gap-2">
              <Label htmlFor={brandId}>Marca</Label>
              <Input
                id={brandId}
                maxLength={120}
                placeholder="es. Svelto"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
              />
            </div>
            <div className="grid content-start gap-2">
              <Label htmlFor={variantNameId}>Nome</Label>
              <Input
                id={variantNameId}
                maxLength={80}
                placeholder="es. Maxipacco"
                aria-describedby={`${variantNameId}-hint`}
                value={variantName}
                onChange={(e) => setVariantName(e.target.value)}
              />
              <p id={`${variantNameId}-hint`} className="text-muted-foreground text-xs">
                Per distinguerla dalle altre della stessa marca: Maxipacco, Ricarica, Limone.
              </p>
            </div>
          </div>

          <PhotoField draft={photo} onChange={setPhoto} onReading={onReading} />
        </FormSection>

        <div className="grid gap-6">
          <FormSection title="Confezione e prezzo">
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
                label="Pezzi per confezione"
                placeholder="es. 3"
                value={packText}
                onChange={setPackText}
                invalid={packWrong}
                error={PACK_ERROR}
                hint="Il pacco da 3 bottiglie è 3: −1 e +1 contano le bottiglie, un carico le aggiunge tutte."
              />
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
          </FormSection>

          <FormSection title="Qualità e note">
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
              <Label htmlFor={noteId}>Extra</Label>
              <Input
                id={noteId}
                maxLength={240}
                placeholder="es. pacco da 3, in offerta"
                value={note}
                onChange={(e) => setNote(e.target.value)}
              />
            </div>
          </FormSection>
        </div>
      </div>

      <SaveBar
        failed={failed ? 'Marca non salvata: controlla che l’app sia avviata e riprova.' : null}
        busy={busy}
        valid={valid}
        onCancel={() => onDone({ saved: null, label: null })}
        onSave={submit}
      />
      <LeaveGuard dirty={dirty} what="questa marca" />
    </section>
  );
}
