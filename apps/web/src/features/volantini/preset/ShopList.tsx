// I negozi di un preset nel suo riquadro: un `Item` per negozio con il logo, il nome
// (anche sul telefono: Conad e Conad City hanno loghi quasi uguali) e la × che toglie
// subito (al suo posto, «Rimettilo»), in due colonne dal tablet, i primi 10 e gli altri
// a richiesta; poi «Aggiungi negozi», che apre la scelta.

import type { Preset } from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from '@rc/ui/components/item';
import { Plus, X } from 'lucide-react';
import { type Ref, useRef, useState } from 'react';

import { RetailerLogo } from '../components/RetailerLogo.tsx';
import { ShopsDialog } from '../components/ShopsDialog.tsx';
import { knownRetailers } from '../lib/retailers.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { Removed } from './Removed.tsx';
import { firstOnes, ITEM_GRID, SHOWN, ShowAll } from './ShowAll.tsx';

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
  const [all, setAll] = useState(false);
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
  const items = retailers.map((r) => (
    <Item key={r.slug} role="listitem" variant="outline" size="sm" className="bg-background">
      <ItemMedia>
        <RetailerLogo r={r} className="size-8" />
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle>{r.name}</ItemTitle>
      </ItemContent>
      <ItemActions>
        <Button
          ref={(el) => {
            if (el && focusRemove.current === r.slug) {
              focusRemove.current = null;
              el.focus();
            }
          }}
          variant="ghost"
          size="icon-sm"
          aria-label={`Togli ${r.name}`}
          onClick={() => remove(r.slug, r.name)}
        >
          <X />
        </Button>
      </ItemActions>
    </Item>
  ));
  const at = gone && retailers.filter((r) => preset.retailers.indexOf(r.slug) < gone.at).length;
  if (gone && at !== null)
    items.splice(
      // Il posto tra i negozi che si vedono (un'insegna sconosciuta non ha pillola).
      at,
      0,
      <Removed key={`tolto:${gone.slug}`} name={gone.name} onRestore={restore} />,
    );
  return (
    <div className="grid gap-2">
      {items.length > 0 && (
        <ItemGroup aria-labelledby={labelledBy} className={ITEM_GRID}>
          {firstOnes(items, all, at)}
        </ItemGroup>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button ref={addRef} variant="outline" size="sm" onClick={() => setOpen(true)}>
          <Plus /> Aggiungi negozi
        </Button>
        <ShowAll count={retailers.length} noun="negozi" all={all} onToggle={() => setAll(!all)} />
      </div>
      <ShopsDialog
        open={open}
        onOpenChange={setOpen}
        preset={preset}
        // I negozi nuovi vanno in fondo: oltre il decimo, l'elenco si apre per mostrarli.
        onSaved={(next) => {
          if (next.length > SHOWN) setAll(true);
        }}
      />
    </div>
  );
}
