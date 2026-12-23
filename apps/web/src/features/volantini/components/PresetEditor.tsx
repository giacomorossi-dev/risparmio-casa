// La finestra del preset: solo il nome. «Nuovo preset» con Crea, «Rinomina «…»» con
// Salva. Negozi e prodotti si cambiano nel riquadro del preset.

import { isNameTaken, type Preset } from '@rc/dc/model';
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
import { type ComponentProps, useState } from 'react';
import { useVolantini } from '../lib/useVolantini.tsx';
import { DISPLAY } from './Price.tsx';

/** Cosa non va nel nome, o null. */
function nameProblem(presets: readonly Preset[], name: string, id: string | undefined) {
  if (!name.trim()) return 'Scrivi un nome.';
  return isNameTaken(presets, name, id) ? 'Hai già un preset con questo nome.' : null;
}

/** Il nome nella finestra: riparte dal preset ogni volta che la finestra si apre. */
function useNameDraft(open: boolean, preset: Preset | null) {
  const [name, setName] = useState('');
  const [showError, setShowError] = useState(false);
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setName(preset?.name ?? '');
      setShowError(false);
    }
  }
  return { name, setName, showError, setShowError };
}

export function PresetEditor({
  open,
  presetId,
  onClose,
  onCreated,
  finalFocus,
}: {
  open: boolean;
  /** null: nuovo preset. */
  presetId: string | null;
  onClose: () => void;
  onCreated?: (preset: Preset) => void;
  finalFocus?: ComponentProps<typeof DialogContent>['finalFocus'];
}) {
  const v = useVolantini();
  const preset = v.presets.find((p) => p.id === presetId) ?? null;
  const { name, setName, showError, setShowError } = useNameDraft(open, preset);
  const nameError = nameProblem(v.presets, name, preset?.id);
  const save = () => {
    if (nameError) {
      setShowError(true);
      return;
    }
    if (preset)
      v.updatePreset(preset.id, {
        name: name.trim(),
        retailers: preset.retailers,
        products: preset.products,
      });
    else onCreated?.(v.createPreset({ name: name.trim(), retailers: [], products: [] }));
    onClose();
  };
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent finalFocus={finalFocus}>
        <DialogHeader>
          <DialogTitle className={cn(DISPLAY, 'text-3xl font-bold')}>
            {preset ? `Rinomina «${preset.name}»` : 'Nuovo preset'}
          </DialogTitle>
        </DialogHeader>
        <form
          id="preset-form"
          className="grid gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <Label htmlFor="vl-preset-name">Nome</Label>
          <Input
            id="vl-preset-name"
            value={name}
            aria-invalid={showError && nameError !== null}
            aria-describedby={showError && nameError ? 'vl-preset-name-error' : undefined}
            onChange={(e) => setName(e.target.value)}
          />
          {showError && nameError && (
            <p id="vl-preset-name-error" className="text-destructive text-sm">
              {nameError}
            </p>
          )}
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Annulla
          </Button>
          <Button type="submit" form="preset-form">
            {preset ? 'Salva' : 'Crea'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
