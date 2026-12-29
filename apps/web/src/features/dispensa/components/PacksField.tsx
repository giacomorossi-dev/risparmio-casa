// Le confezioni di una marca nella sua pagina: una scheda per confezione (pezzi, prezzo,
// negozio, «Togli») e «Aggiungi una confezione». Almeno una: l'ultima non si toglie.
import { Button } from '@rc/ui/components/button';
import { Label } from '@rc/ui/components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@rc/ui/components/select';
import { Plus, X } from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';

import { type DispensaPack, type DispensaStore, packName } from '../lib/stock.ts';
import { NumberField, numberText, readNumber } from './formParts.tsx';

export const NO_STORE = '__none__';

/** Una confezione come è scritta nella pagina. */
export interface PackDraft {
  /** per React: l'id, o uno provvisorio per quelle nuove */
  key: string;
  id?: string | undefined;
  pieces: string;
  price: string;
  storeId: string;
}

const PIECES_ERROR = 'Scrivi un numero intero da 1 a 999, es. 6';
const PRICE_ERROR = 'Scrivi un prezzo, es. 2,10';

/** I pezzi scritti: vuoto vale 1 (la singola), sbagliato NaN. */
export const readPieces = (text: string): number => {
  const n = readNumber(text, (v) => Number.isInteger(v) && v >= 1 && v <= 999);
  return n ?? 1;
};
export const readPrice = (text: string) => readNumber(text, (n) => n >= 0);

export const packDraft = (pack: DispensaPack): PackDraft => ({
  key: pack.id,
  id: pack.id,
  pieces: String(pack.pieces),
  price: numberText(pack.price),
  storeId: pack.storeId ?? NO_STORE,
});

export const packWrong = (d: PackDraft) =>
  Number.isNaN(readPieces(d.pieces)) || Number.isNaN(readPrice(d.price));

/** Le confezioni da mandare all'API: quelle che c'erano col loro id. */
export const packsBody = (drafts: readonly PackDraft[]) =>
  drafts.map((d) => ({
    ...(d.id ? { id: d.id } : {}),
    pieces: readPieces(d.pieces),
    price: readPrice(d.price),
    storeId: d.storeId === NO_STORE ? null : d.storeId,
  }));

function PackCard({
  draft,
  stores,
  only,
  onChange,
  onRemove,
  piecesRef,
}: {
  draft: PackDraft;
  stores: readonly DispensaStore[];
  /** L'unica confezione: non si toglie. */
  only: boolean;
  onChange: (next: PackDraft) => void;
  onRemove: () => void;
  piecesRef: (el: HTMLInputElement | null) => void;
}) {
  const titleId = useId();
  const storeLabelId = useId();
  const pieces = readPieces(draft.pieces);
  const name = Number.isNaN(pieces) ? 'Confezione' : packName({ pieces });
  const storeItems: Record<string, string> = {
    [NO_STORE]: 'Nessuno',
    ...Object.fromEntries(stores.map((s) => [s.id, s.name])),
  };
  return (
    <li>
      <fieldset aria-labelledby={titleId} className="grid min-w-0 gap-4 rounded-2xl border p-4">
        <div className="flex items-center justify-between gap-2">
          <p id={titleId} className="text-sm font-medium">
            {name}
          </p>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="-mr-2 aria-disabled:opacity-50"
            aria-label={`Togli la confezione ${name}`}
            disabled={only}
            focusableWhenDisabled
            onClick={onRemove}
          >
            <X aria-hidden /> Togli
          </Button>
        </div>
        <div className="grid gap-4 sm:grid-cols-[minmax(0,6rem)_minmax(0,1fr)_minmax(0,1fr)]">
          <NumberField
            label="Pezzi"
            placeholder="es. 6"
            value={draft.pieces}
            onChange={(v) => onChange({ ...draft, pieces: v })}
            invalid={Number.isNaN(pieces)}
            error={PIECES_ERROR}
            inputRef={piecesRef}
          />
          <NumberField
            label="Prezzo (€)"
            placeholder="es. 2,10"
            value={draft.price}
            onChange={(v) => onChange({ ...draft, price: v })}
            invalid={Number.isNaN(readPrice(draft.price))}
            error={PRICE_ERROR}
          />
          <div className="grid min-w-0 content-start gap-2">
            <Label id={storeLabelId}>Negozio</Label>
            <Select
              items={storeItems}
              value={draft.storeId}
              onValueChange={(v) => onChange({ ...draft, storeId: v ?? NO_STORE })}
            >
              <SelectTrigger className="w-full" aria-labelledby={`${storeLabelId} ${titleId}`}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_STORE}>Nessuno</SelectItem>
                {stores.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </fieldset>
    </li>
  );
}

export function PacksField({
  packs,
  stores,
  onChange,
}: {
  packs: readonly PackDraft[];
  stores: readonly DispensaStore[];
  onChange: (packs: PackDraft[]) => void;
}) {
  const addRef = useRef<HTMLButtonElement>(null);
  const inputs = useRef(new Map<string, HTMLInputElement>());
  const nextKey = useRef(0);
  // Dopo «Aggiungi» il fuoco va sui pezzi della nuova; dopo «Togli» su «Aggiungi».
  const [focus, setFocus] = useState<string | null>(null);
  useEffect(() => {
    if (focus === null) return;
    if (focus === 'add') addRef.current?.focus();
    else inputs.current.get(focus)?.focus();
    setFocus(null);
  }, [focus]);

  const add = () => {
    const key = `nuova-${nextKey.current++}`;
    onChange([...packs, { key, pieces: '', price: '', storeId: NO_STORE }]);
    setFocus(key);
  };

  return (
    <div className="grid gap-4">
      <ul className="grid gap-4">
        {packs.map((draft) => (
          <PackCard
            key={draft.key}
            draft={draft}
            stores={stores}
            only={packs.length === 1}
            onChange={(next) => onChange(packs.map((p) => (p.key === draft.key ? next : p)))}
            onRemove={() => {
              if (packs.length === 1) return;
              onChange(packs.filter((p) => p.key !== draft.key));
              setFocus('add');
            }}
            piecesRef={(el) => {
              if (el) inputs.current.set(draft.key, el);
              else inputs.current.delete(draft.key);
            }}
          />
        ))}
      </ul>
      <Button
        ref={addRef}
        type="button"
        variant="outline"
        className="justify-self-start"
        onClick={add}
      >
        <Plus aria-hidden /> Aggiungi una confezione
      </Button>
    </div>
  );
}
