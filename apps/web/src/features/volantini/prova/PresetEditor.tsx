// Prototipo, editor del preset in una schermata sola: nome, negozi (i tuoi in
// alto, poi suggerimenti e ricerca), prodotti. Duplica ed Elimina in fondo.

import { copyName, isNameTaken, type Preset, type ProductQuery } from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@rc/ui/components/dialog';
import { Input } from '@rc/ui/components/input';
import { Label } from '@rc/ui/components/label';
import { cn } from '@rc/ui/lib/utils';
import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { useVolantini } from '../lib/useVolantini.tsx';
import { RetailerLogo as Logo, ProductBar } from './Offerte.tsx';
import { DISPLAY, TEMA } from './Prezzo.tsx';

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-ring';
const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** I negozi scelti in alto; sotto, gli iper e supermercati o quelli che cerchi. */
function RetailerPicker({
  value,
  onChange,
}: {
  value: string[];
  onChange: (slugs: string[]) => void;
}) {
  const { catalog } = useVolantini();
  const [query, setQuery] = useState('');
  const chosen = new Set(value);
  const selected = value.flatMap((s) => catalog.bySlug.get(s) ?? []);
  const q = fold(query.trim());
  const candidates = catalog.retailers.filter((r) => !chosen.has(r.slug));
  const shown =
    q.length >= 2
      ? candidates.filter((r) => fold(r.name).includes(q)).slice(0, 12)
      : candidates
          .filter((r) => r.kind !== 'brand' && r.category.url.endsWith('/iper-e-super'))
          .slice(0, 16);
  return (
    <div className="grid gap-3">
      <ul aria-label="Negozi scelti" className="flex flex-wrap gap-2">
        {selected.map((r) => (
          <li
            key={r.slug}
            className="bg-secondary inline-flex items-center gap-1.5 rounded-full py-1 pr-1 pl-1.5 text-sm"
          >
            <Logo r={r} />
            {r.name}
            <button
              type="button"
              aria-label={`Togli ${r.name}`}
              onClick={() => onChange(value.filter((s) => s !== r.slug))}
              className={cn('hover:bg-background rounded-full p-1', FOCUS)}
            >
              <X className="size-3.5" />
            </button>
          </li>
        ))}
        {selected.length === 0 && (
          <li className="text-muted-foreground text-sm">Nessun negozio: aggiungili qui sotto.</li>
        )}
      </ul>
      <Input
        aria-label="Cerca un negozio da aggiungere"
        placeholder="Cerca un negozio da aggiungere, per esempio Esselunga"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="grid gap-2">
        <p className="text-muted-foreground text-xs">
          {q.length >= 2 ? `Trovati: ${shown.length}` : 'Iper e supermercati'}
        </p>
        <ul className="flex flex-wrap gap-2">
          {shown.map((r) => (
            <li key={r.slug}>
              <button
                type="button"
                onClick={() => onChange([...value, r.slug])}
                className={cn(
                  'hover:bg-accent inline-flex items-center gap-1.5 rounded-full border border-dashed py-1 pr-3 pl-1.5 text-sm',
                  FOCUS,
                )}
              >
                <Logo r={r} />
                <Plus className="size-3.5" />
                {r.name}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

interface Draft {
  name: string;
  retailers: string[];
  products: ProductQuery[];
}

const EMPTY: Draft = { name: '', retailers: [], products: [] };

/** Annulla, Elimina (con conferma sul posto), Duplica, Salva. */
function Footer({
  preset,
  onDuplicate,
  onDelete,
  onClose,
}: {
  preset: Preset | null;
  onDuplicate: () => void;
  onDelete: () => void;
  onClose: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <DialogFooter className="flex-row flex-wrap items-center sm:justify-between">
      <div className="flex gap-2">
        {preset &&
          (confirming ? (
            <>
              <Button variant="destructive" size="sm" onClick={onDelete}>
                Sì, elimina «{preset.name}»
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirming(false)}>
                No
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" size="sm" onClick={() => setConfirming(true)}>
                Elimina
              </Button>
              <Button variant="ghost" size="sm" onClick={onDuplicate}>
                Duplica
              </Button>
            </>
          ))}
      </div>
      <div className="flex gap-2">
        <Button variant="outline" onClick={onClose}>
          Annulla
        </Button>
        <Button type="submit" form="preset-form">
          Salva
        </Button>
      </div>
    </DialogFooter>
  );
}

export function PresetEditor({
  open,
  presetId,
  onClose,
}: {
  open: boolean;
  /** null: nuovo preset. */
  presetId: string | null;
  onClose: () => void;
}) {
  const v = useVolantini();
  const preset = v.presets.find((p) => p.id === presetId) ?? null;
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [showError, setShowError] = useState(false);
  // Riparte dal preset ogni volta che si apre.
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setDraft(
        preset
          ? { name: preset.name, retailers: preset.retailers, products: preset.products }
          : EMPTY,
      );
      setShowError(false);
    }
  }
  const nameError = !draft.name.trim()
    ? 'Scrivi un nome.'
    : isNameTaken(v.presets, draft.name, preset?.id)
      ? 'Hai già un preset con questo nome.'
      : null;
  const save = () => {
    if (nameError) {
      setShowError(true);
      return;
    }
    const clean = { ...draft, name: draft.name.trim() };
    if (preset) v.updatePreset(preset.id, clean);
    else v.createPreset(clean);
    onClose();
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className={cn(TEMA, 'flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-2xl')}>
        <DialogHeader>
          <DialogTitle className={cn(DISPLAY, 'text-3xl font-bold')}>
            {preset ? 'Modifica il preset' : 'Nuovo preset'}
          </DialogTitle>
        </DialogHeader>
        <form
          id="preset-form"
          className="-m-1 grid min-h-0 flex-1 gap-6 overflow-y-auto p-1"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <div className="grid gap-2">
            <Label htmlFor="prova-preset-name" className={cn(DISPLAY, 'text-lg font-semibold')}>
              Nome
            </Label>
            <Input
              id="prova-preset-name"
              value={draft.name}
              aria-invalid={showError && nameError !== null}
              aria-describedby={showError && nameError ? 'prova-preset-name-error' : undefined}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
            {showError && nameError && (
              <p id="prova-preset-name-error" className="text-destructive text-sm">
                {nameError}
              </p>
            )}
          </div>
          <fieldset className="grid gap-2">
            <legend className={cn(DISPLAY, 'mb-2 text-lg font-semibold')}>Negozi</legend>
            <RetailerPicker
              value={draft.retailers}
              onChange={(retailers) => setDraft({ ...draft, retailers })}
            />
          </fieldset>
          <fieldset className="grid gap-2">
            <legend className={cn(DISPLAY, 'mb-2 text-lg font-semibold')}>Prodotti</legend>
            <ProductBar
              products={draft.products}
              onChange={(products) => setDraft({ ...draft, products })}
            />
          </fieldset>
        </form>
        <Footer
          preset={preset}
          onClose={onClose}
          onDuplicate={() => {
            v.createPreset({ ...draft, name: copyName(v.presets, draft.name || 'preset') });
            onClose();
          }}
          onDelete={() => {
            if (preset) v.removePreset(preset.id);
            onClose();
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
