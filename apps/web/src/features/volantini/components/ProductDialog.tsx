// La finestra di un prodotto: aggiungerne uno a un preset o modificarlo. Salva da sé nel
// preset: un prodotto nuovo va in fondo, uno modificato sostituisce quello col suo nome di
// partenza (se nel frattempo un'altra scheda l'ha tolto, va in fondo).

import { type Preset, type ProductQuery, sameRuleName } from '@rc/dc/model';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@rc/ui/components/dialog';
import { cn } from '@rc/ui/lib/utils';
import { type ComponentProps, useState } from 'react';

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

/** Un numero nuovo a ogni apertura: il modulo riparte da capo. */
function useOpenSession(open: boolean) {
  const [session, setSession] = useState(0);
  const [wasOpen, setWasOpen] = useState(open);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) setSession((n) => n + 1);
  }
  return session;
}

export function ProductDialog({
  open,
  onOpenChange,
  presetId,
  rule,
  onSaved,
  finalFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Il preset in cui si aggiunge o si modifica. */
  presetId: string;
  /** Il prodotto da modificare; null: uno nuovo. */
  rule: ProductQuery | null;
  onSaved?: (rule: ProductQuery, preset: Preset) => void;
  finalFocus?: ComponentProps<typeof DialogContent>['finalFocus'];
}) {
  const v = useVolantini();
  const session = useOpenSession(open);
  const preset = v.presets.find((p) => p.id === presetId);
  if (!preset) return null;
  const original = rule?.name ?? null;
  const others = preset.products.filter(
    (p) => original === null || !sameRuleName(p.name, original),
  );
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent finalFocus={finalFocus} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className={cn(DISPLAY, 'text-3xl font-bold')}>
            {rule ? `Modifica «${rule.name}»` : 'Nuovo prodotto'}
          </DialogTitle>
        </DialogHeader>
        <RuleEditor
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
