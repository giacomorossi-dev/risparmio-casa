// La finestra di un prodotto: aggiungerne uno a un preset o modificarlo. Salva da sé nel
// preset: un prodotto nuovo va in fondo, uno modificato sostituisce quello col suo nome di
// partenza (se nel frattempo un'altra scheda l'ha tolto, va in fondo). Dalle Offerte un
// menu dice in quale (anche con un preset solo): se quello scelto sparisce, il primo.

import { type Preset, type ProductQuery, sameRuleName } from '@rc/dc/model';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@rc/ui/components/dialog';
import { Label } from '@rc/ui/components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@rc/ui/components/select';
import { cn } from '@rc/ui/lib/utils';
import { type ComponentProps, useId, useRef, useState } from 'react';

import { sortedPresets } from '../lib/presetScope.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { RuleEditor } from '../offerte/RuleEditor.tsx';
import { DISPLAY } from './Price.tsx';

/** I prodotti con `next` al posto di quello che si chiamava `original`, o in fondo. */
export function withProduct(
  products: readonly ProductQuery[],
  original: string | null,
  next: ProductQuery,
): ProductQuery[] {
  const at = original === null ? -1 : products.findIndex((p) => sameRuleName(p.name, original));
  return at < 0 ? [...products, next] : products.map((p, i) => (i === at ? next : p));
}

/** Un numero nuovo a ogni apertura (il modulo riparte da capo) e il preset scelto nel menu. */
function useOpenSession(open: boolean) {
  const [session, setSession] = useState(0);
  const [chosen, setChosen] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setSession((n) => n + 1);
      setChosen(null);
    }
  }
  return { session, chosen, setChosen };
}

/** Il menu «Preset» della finestra. */
function PresetField({
  presets,
  value,
  onChange,
}: {
  presets: readonly Preset[];
  value: string;
  onChange: (id: string) => void;
}) {
  const id = useId();
  const items = sortedPresets(presets).map((p) => ({ value: p.id, label: p.name }));
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>Preset</Label>
      <Select items={items} value={value} onValueChange={(next) => next && onChange(next)}>
        <SelectTrigger id={id} aria-label="Preset" className="min-w-40">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((p) => (
            <SelectItem key={p.value} value={p.value}>
              {p.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function ProductDialog({
  open,
  onOpenChange,
  presetId,
  rule,
  choosePreset = false,
  onSaved,
  finalFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Il preset in cui si aggiunge o si modifica (con `choosePreset`, quello di partenza). */
  presetId: string | null;
  /** Un menu per sceglierlo (c'è anche con un preset solo). */
  choosePreset?: boolean;
  /** Il prodotto da modificare; null: uno nuovo. */
  rule: ProductQuery | null;
  onSaved?: (rule: ProductQuery, preset: Preset) => void;
  finalFocus?: ComponentProps<typeof DialogContent>['finalFocus'];
}) {
  const v = useVolantini();
  const { session, chosen, setChosen } = useOpenSession(open);
  const nameRef = useRef<HTMLInputElement>(null);
  // Quello scelto nel menu, se c'è ancora; se no quello di partenza; se no il primo.
  const preset =
    v.presets.find((p) => p.id === chosen) ??
    v.presets.find((p) => p.id === presetId) ??
    (choosePreset ? sortedPresets(v.presets)[0] : undefined);
  if (!preset) return null;
  const original = rule?.name ?? null;
  const others = preset.products.filter(
    (p) => original === null || !sameRuleName(p.name, original),
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        // Si parte dal nome, non dal menu del preset (il primo campo): scrivendo subito il
        // nome, lo spazio aprirebbe il menu.
        initialFocus={() => nameRef.current ?? true}
        finalFocus={finalFocus}
        className="flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-md"
      >
        <DialogHeader>
          <DialogTitle className={cn(DISPLAY, 'text-3xl font-bold')}>
            {rule ? `Modifica «${rule.name}»` : 'Nuovo prodotto'}
          </DialogTitle>
        </DialogHeader>
        <RuleEditor
          nameRef={nameRef}
          lead={
            choosePreset && (
              <PresetField presets={v.presets} value={preset.id} onChange={setChosen} />
            )
          }
          key={session}
          rule={rule}
          others={others}
          previewIn={preset.retailers}
          submitLabel={rule ? 'Salva' : 'Aggiungi'}
          onCancel={() => onOpenChange(false)}
          onSave={(next) => {
            v.updatePreset(preset.id, {
              name: preset.name,
              retailers: preset.retailers,
              products: withProduct(preset.products, original, next),
            });
            onSaved?.(next, preset);
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}
