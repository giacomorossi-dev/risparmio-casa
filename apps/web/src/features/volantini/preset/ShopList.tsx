// I negozi di un preset nel suo riquadro: pillole con il logo, il nome (anche sul
// telefono: Conad e Conad City hanno loghi quasi uguali) e la × che toglie subito (al
// posto della pillola, «Rimettilo»); poi «Aggiungi negozi», che apre la scelta.

import type { Preset } from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import { cn } from '@rc/ui/lib/utils';
import { Plus, X } from 'lucide-react';
import { type Ref, useRef, useState } from 'react';

import { RetailerLogo } from '../components/RetailerLogo.tsx';
import { ShopsDialog } from '../components/ShopsDialog.tsx';
import { knownRetailers } from '../lib/retailers.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { Removed } from './Removed.tsx';

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-ring';

export function ShopList({
  preset,
  labelledBy,
  addRef,
}: {
  preset: Preset;
  labelledBy: string;
  /** Il pulsante «Aggiungi negozi»: dopo la creazione del preset il fuoco va lì. */
  addRef?: Ref<HTMLButtonElement> | undefined;
}) {
  const v = useVolantini();
  const [open, setOpen] = useState(false);
  // L'ultimo negozio tolto e dov'era.
  const [removed, setRemoved] = useState<{ slug: string; name: string; at: number } | null>(null);
  const retailers = knownRetailers(preset.retailers, v.catalog.bySlug);
  const save = (next: string[]) =>
    v.updatePreset(preset.id, { name: preset.name, retailers: next, products: preset.products });
  const remove = (slug: string, name: string) => {
    const at = preset.retailers.indexOf(slug);
    if (at < 0) return;
    setRemoved({ slug, name, at });
    save(preset.retailers.filter((s) => s !== slug));
  };
  // Nel frattempo il negozio è tornato (dalla scelta dei negozi o da un'altra scheda):
  // «Rimettilo» non c'è più.
  const gone = removed && !preset.retailers.includes(removed.slug) ? removed : null;
  // Rimesso un negozio, il fuoco va sulla sua ×.
  const focusRemove = useRef<string | null>(null);
  const restore = () => {
    if (!gone) return;
    setRemoved(null);
    focusRemove.current = gone.slug;
    save(preset.retailers.toSpliced(Math.min(gone.at, preset.retailers.length), 0, gone.slug));
  };
  const pills = retailers.map((r) => (
    <li
      key={r.slug}
      className="bg-background inline-flex items-center gap-2 rounded-full border py-1 pr-1 pl-1 text-sm"
    >
      <RetailerLogo r={r} />
      <span>{r.name}</span>
      <button
        ref={(el) => {
          if (el && focusRemove.current === r.slug) {
            focusRemove.current = null;
            el.focus();
          }
        }}
        type="button"
        aria-label={`Togli ${r.name}`}
        onClick={() => remove(r.slug, r.name)}
        className={cn('hover:bg-muted rounded-full p-1', FOCUS)}
      >
        <X className="size-3.5" />
      </button>
    </li>
  ));
  if (gone)
    pills.splice(
      // Il posto tra i negozi che si vedono (un'insegna sconosciuta non ha pillola).
      retailers.filter((r) => preset.retailers.indexOf(r.slug) < gone.at).length,
      0,
      <Removed key={`tolto:${gone.slug}`} name={gone.name} shape="pill" onRestore={restore} />,
    );
  return (
    <div className="grid gap-2">
      {pills.length > 0 && (
        <ul aria-labelledby={labelledBy} className="flex flex-wrap gap-2">
          {pills}
        </ul>
      )}
      <Button
        ref={addRef}
        variant="outline"
        size="sm"
        className="justify-self-start"
        onClick={() => setOpen(true)}
      >
        <Plus /> Aggiungi negozi
      </Button>
      <ShopsDialog open={open} onOpenChange={setOpen} preset={preset} />
    </div>
  );
}
