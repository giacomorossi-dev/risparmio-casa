import { Button } from '@rc/ui/components/button';
import { ChevronRight, Info, Pin, RotateCcw } from 'lucide-react';

import { ABOUT } from '../about.ts';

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

/** Qualche riga sull'utilità: cosa calcola, un esempio, come leggere il risultato. */
export function ToolAbout({ slug, className }: { slug: string; className?: string }) {
  return (
    <div className={`flex flex-col gap-2 ${className ?? ''}`}>
      {(ABOUT[slug] ?? []).map((paragraph) => (
        <p key={paragraph}>{paragraph}</p>
      ))}
    </div>
  );
}

/** Nella finestra, dove lo spazio è poco: la spiegazione si apre a richiesta. */
export function ToolAboutToggle({ slug }: { slug: string }) {
  return (
    <details className="group text-sm">
      <summary className="text-primary focus-visible:ring-ring/50 inline-flex cursor-pointer list-none items-center gap-1 rounded-md font-medium outline-none focus-visible:ring-3 [&::-webkit-details-marker]:hidden">
        <ChevronRight
          className="size-4 transition-transform group-open:rotate-90"
          aria-hidden="true"
        />
        Come funziona
      </summary>
      <ToolAbout slug={slug} className="text-muted-foreground mt-2" />
    </details>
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
