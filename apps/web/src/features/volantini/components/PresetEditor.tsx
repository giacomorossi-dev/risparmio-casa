// L'editor dei preset, in una finestra sola: nome, negozi, prodotti; in fondo
// Elimina (con conferma sul posto), Duplica, Annulla, Salva.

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
import { Spinner } from '@rc/ui/components/spinner';
import { cn } from '@rc/ui/lib/utils';
import { Plus, RefreshCw, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { shopCount } from '../lib/presetScope.ts';
import type { CatalogState } from '../lib/useCatalog.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { RuleBar } from '../offerte/RuleBar.tsx';
import { DISPLAY } from './Price.tsx';
import { RetailerLogo as Logo } from './RetailerLogo.tsx';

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
  const searchRef = useRef<HTMLInputElement>(null);
  /**
   * Il pulsante cliccato sparisce (il negozio cambia elenco): senza, il fuoco
   * finirebbe sulla finestra e chi usa la tastiera perderebbe il punto.
   */
  const pick = (next: string[]) => {
    searchRef.current?.focus();
    onChange(next);
  };
  const chosen = new Set(value);
  const selected = value.flatMap((s) => catalog.bySlug.get(s) ?? []);
  const q = fold(query.trim());
  // Solo negozi: i marchi (Barilla, Mulino Bianco…) non hanno una lista della spesa.
  const candidates = catalog.retailers.filter((r) => !chosen.has(r.slug) && r.kind !== 'brand');
  const shown =
    q.length >= 2
      ? candidates.filter((r) => fold(r.name).includes(q)).slice(0, 12)
      : candidates.filter((r) => r.category.url.endsWith('/iper-e-super')).slice(0, 16);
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
              onClick={() => pick(value.filter((s) => s !== r.slug))}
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
        ref={searchRef}
        aria-label="Cerca un negozio da aggiungere"
        placeholder="Cerca un negozio da aggiungere, per esempio Esselunga"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          // Invio aggiunge il primo trovato, invece di salvare il preset.
          if (e.key !== 'Enter') return;
          e.preventDefault();
          const first = q.length >= 2 ? shown[0] : undefined;
          if (!first) return;
          onChange([...value, first.slug]);
          setQuery('');
        }}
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
                onClick={() => pick([...value, r.slug])}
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
      <CatalogInfo catalog={catalog} />
    </div>
  );
}

/** "937 insegne, aggiornate il 14/12/2026" e Aggiorna; o l'aggiornamento in corso; o l'errore. */
function CatalogInfo({ catalog }: { catalog: CatalogState }) {
  const { status, error } = catalog;
  if (error)
    return (
      <p className="text-destructive flex flex-wrap items-center gap-2 text-xs">
        {error}
        <Button type="button" variant="ghost" size="xs" onClick={catalog.retry}>
          Riprova
        </Button>
      </p>
    );
  if (!status) return null;
  if (status.building)
    return (
      <p className="text-muted-foreground flex items-center gap-1.5 text-xs">
        <Spinner /> Aggiornamento dell'elenco delle insegne
        {status.progress && ` ${status.progress.done}/${status.progress.total}`}
      </p>
    );
  return (
    <p className="text-muted-foreground flex flex-wrap items-center gap-2 text-xs">
      {status.updatedAt &&
        `${status.count} insegne, aggiornate il ${new Date(status.updatedAt).toLocaleDateString('it-IT')}`}
      <Button
        type="button"
        variant="ghost"
        size="xs"
        aria-label="Aggiorna l'elenco delle insegne"
        onClick={catalog.update}
      >
        <RefreshCw /> Aggiorna
      </Button>
    </p>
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

/** Cosa non va nel nome, o null. */
function nameProblem(presets: readonly Preset[], name: string, id: string | undefined) {
  if (!name.trim()) return 'Scrivi un nome.';
  return isNameTaken(presets, name, id) ? 'Hai già un preset con questo nome.' : null;
}

/** La bozza dell'editor: riparte dal preset ogni volta che la finestra si apre. */
function useDraft(open: boolean, preset: Preset | null) {
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [showError, setShowError] = useState(false);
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
  return { draft, setDraft, showError, setShowError };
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
  const { draft, setDraft, showError, setShowError } = useDraft(open, preset);
  const nameError = nameProblem(v.presets, draft.name, preset?.id);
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
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-2xl">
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
            <Label htmlFor="vl-preset-name" className={cn(DISPLAY, 'text-lg font-semibold')}>
              Nome
            </Label>
            <Input
              id="vl-preset-name"
              value={draft.name}
              aria-invalid={showError && nameError !== null}
              aria-describedby={showError && nameError ? 'vl-preset-name-error' : undefined}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
            />
            {showError && nameError && (
              <p id="vl-preset-name-error" className="text-destructive text-sm">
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
            <p className="text-muted-foreground text-sm">
              Leggo i volantini di tutte le insegne dei preset (ora{' '}
              {shopCount(v.presets, { id: preset?.id ?? null, retailers: draft.retailers })}): ogni
              insegna in più allunga la lettura dei volantini nuovi.
            </p>
          </fieldset>
          <fieldset className="grid gap-2">
            <legend className={cn(DISPLAY, 'mb-2 text-lg font-semibold')}>Prodotti</legend>
            <RuleBar
              manageCategories={false}
              rules={draft.products}
              onChange={(products) => setDraft({ ...draft, products })}
              previewIn={draft.retailers}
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
