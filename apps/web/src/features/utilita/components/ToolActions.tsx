import { Button } from '@rc/ui/components/button';
import { Info, Pin, RotateCcw } from 'lucide-react';

// Pezzi comuni alla pagina di un'utilità e alla finestra Utilità.

/** «Ricomincia»: cancella i numeri scritti (chi lo usa rimonta il corpo dell'utilità). */
export function ResetButton({ onReset }: { onReset: () => void }) {
  return (
    <Button type="button" variant="outline" size="sm" onClick={onReset}>
      <RotateCcw />
      Ricomincia
    </Button>
  );
}

/** La puntina delle preferite, come sulle schede della pagina Utilità. */
export function PinButton({ pinned, onToggle }: { pinned: boolean; onToggle: () => void }) {
  const label = pinned ? 'Togli dai preferiti' : 'Aggiungi ai preferiti';
  return (
    <Button
      type="button"
      variant="outline"
      size="icon-sm"
      aria-label={label}
      title={label}
      onClick={onToggle}
    >
      <Pin className={pinned ? 'fill-primary text-primary' : ''} />
    </Button>
  );
}

export function EstimateNote() {
  return (
    <p className="text-muted-foreground flex items-start gap-2 text-xs">
      <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      Risultato indicativo: si basa su valori medi e può variare nella realtà.
    </p>
  );
}
