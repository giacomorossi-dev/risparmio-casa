// La finestra «Aggiungi negozi» del riquadro di un preset: la scelta dei negozi su una
// bozza, l'avviso di quante insegne si leggono, Annulla e Salva (salva tutta la scelta).

import type { Preset } from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@rc/ui/components/dialog';
import { cn } from '@rc/ui/lib/utils';
import { useRef, useState } from 'react';

import { shopCount } from '../lib/presetScope.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { DISPLAY } from './Price.tsx';
import { RetailerPicker } from './RetailerPicker.tsx';

/** La bozza dei negozi: riparte dal preset ogni volta che la finestra si apre. */
function useShopDraft(open: boolean, retailers: string[]) {
  const [draft, setDraft] = useState(retailers);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setDraft(retailers);
  }
  return [draft, setDraft] as const;
}

export function ShopsDialog({
  open,
  onOpenChange,
  preset,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  preset: Preset;
  /** Dopo il salvataggio, con i negozi salvati. */
  onSaved?: (retailers: string[]) => void;
}) {
  const v = useVolantini();
  const [draft, setDraft] = useShopDraft(open, preset.retailers);
  const body = useRef<HTMLDivElement>(null);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        // Il fuoco parte dalla ricerca (il primo campo), non dalla × del primo negozio.
        initialFocus={() => body.current?.querySelector('input') ?? true}
        className="flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-2xl"
      >
        <DialogHeader>
          <DialogTitle className={cn(DISPLAY, 'text-3xl font-bold')}>
            Negozi di «{preset.name}»
          </DialogTitle>
        </DialogHeader>
        <div ref={body} className="-m-1 grid min-h-0 flex-1 gap-4 overflow-y-auto p-1">
          <RetailerPicker value={draft} onChange={setDraft} />
          <p className="text-muted-foreground text-sm">
            Leggo i volantini di tutte le insegne dei preset (ora{' '}
            {shopCount(v.presets, { id: preset.id, retailers: draft })}): ogni insegna in più
            allunga la lettura dei volantini nuovi.
          </p>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Annulla
          </Button>
          <Button
            onClick={() => {
              v.updatePreset(preset.id, {
                name: preset.name,
                retailers: draft,
                products: preset.products,
              });
              onSaved?.(draft);
              onOpenChange(false);
            }}
          >
            Salva
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
