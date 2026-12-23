// I negozi di un preset nel suo riquadro: pillole con il logo, il nome (anche sul
// telefono: Conad e Conad City hanno loghi quasi uguali) e la × che toglie subito, con
// «Rimettilo»; poi «Aggiungi negozi», che apre la scelta.

import type { Preset } from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import { cn } from '@rc/ui/lib/utils';
import { Plus, X } from 'lucide-react';
import { type Ref, useState } from 'react';

import { RetailerLogo } from '../components/RetailerLogo.tsx';
import { ShopsDialog } from '../components/ShopsDialog.tsx';
import { knownRetailers } from '../lib/retailers.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { UndoNote } from './UndoNote.tsx';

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
  const restore = () => {
    if (!removed) return;
    setRemoved(null);
    // Nel frattempo il negozio è tornato (dalla scelta dei negozi o da un'altra scheda).
    if (preset.retailers.includes(removed.slug)) return;
    save(
      preset.retailers.toSpliced(Math.min(removed.at, preset.retailers.length), 0, removed.slug),
    );
  };
  return (
    <div className="grid gap-2">
      {retailers.length > 0 && (
        <ul aria-labelledby={labelledBy} className="flex flex-wrap gap-2">
          {retailers.map((r) => (
            <li
              key={r.slug}
              className="bg-background inline-flex items-center gap-2 rounded-full border py-1 pr-1 pl-1 text-sm"
            >
              <RetailerLogo r={r} />
              <span>{r.name}</span>
              <button
                type="button"
                aria-label={`Togli ${r.name}`}
                onClick={() => remove(r.slug, r.name)}
                className={cn('hover:bg-muted rounded-full p-1', FOCUS)}
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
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
      <UndoNote text={removed && `Tolto «${removed.name}».`} onRestore={restore} />
      <ShopsDialog open={open} onOpenChange={setOpen} preset={preset} />
    </div>
  );
}
