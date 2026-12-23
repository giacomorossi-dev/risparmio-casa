// Il riquadro di un preset nella pagina Preset: nome con Modifica, Duplica ed Elimina
// (che chiede conferma alla pagina), negozi e prodotti (le categorie si gestiscono
// dall'intestazione).

import { copyName, type Preset } from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import { toast } from '@rc/ui/components/sonner';
import { cn } from '@rc/ui/lib/utils';
import { Copy, Pencil, Trash2 } from 'lucide-react';
import { type ReactNode, useId } from 'react';

import { DISPLAY } from '../components/Price.tsx';
import { RetailerLogo } from '../components/RetailerLogo.tsx';
import { knownRetailers } from '../lib/retailers.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { RuleBar } from '../offerte/RuleBar.tsx';

/** Una riga etichettata del riquadro. */
function CardRow({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return (
    <div className="grid gap-2 sm:grid-cols-[6rem_1fr] sm:items-start sm:gap-x-6">
      <span id={id} className={cn(DISPLAY, 'text-lg leading-tight font-semibold sm:pt-1')}>
        {label}
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function PresetCard({
  preset,
  onEdit,
  onDelete,
}: {
  preset: Preset;
  onEdit: () => void;
  /** Chiede la conferma; `from` è il pulsante, dove torna il fuoco se si risponde No. */
  onDelete: (from: HTMLElement) => void;
}) {
  const v = useVolantini();
  const ids = { title: useId(), shops: useId(), products: useId() };
  const retailers = knownRetailers(preset.retailers, v.catalog.bySlug);
  const duplicate = () => {
    const copy = v.createPreset({
      name: copyName(v.presets, preset.name),
      retailers: preset.retailers,
      products: preset.products,
    });
    toast(`Duplicato in «${copy.name}».`);
  };
  return (
    <section
      aria-labelledby={ids.title}
      className="bg-muted/70 grid max-w-4xl gap-5 rounded-2xl p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={ids.title} className={cn(DISPLAY, 'text-3xl leading-none font-bold')}>
          {preset.name}
        </h3>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" size="sm" onClick={onEdit}>
            <Pencil /> Modifica
          </Button>
          <Button variant="ghost" size="sm" onClick={duplicate}>
            <Copy /> Duplica
          </Button>
          <Button variant="destructive" size="sm" onClick={(e) => onDelete(e.currentTarget)}>
            <Trash2 /> Elimina
          </Button>
        </div>
      </div>
      <CardRow label="Negozi" id={ids.shops}>
        {retailers.length === 0 ? (
          <Button variant="outline" size="sm" onClick={onEdit}>
            Scegli i negozi
          </Button>
        ) : (
          <ul
            aria-labelledby={ids.shops}
            className="flex flex-wrap gap-x-4 gap-y-2 sm:gap-x-5 sm:pt-1"
          >
            {retailers.map((r) => (
              <li
                key={r.slug}
                className="inline-flex items-center gap-1 text-xs sm:gap-2 sm:text-sm"
              >
                <RetailerLogo r={r} className="size-5 sm:size-6" />
                {/* Anche sul telefono: Conad e Conad City hanno loghi quasi uguali. */}
                <span>{r.name}</span>
              </li>
            ))}
          </ul>
        )}
      </CardRow>
      <CardRow label="Prodotti" id={ids.products}>
        <RuleBar
          labelledBy={ids.products}
          previewIn={preset.retailers}
          rules={preset.products}
          onChange={(products) =>
            v.updatePreset(preset.id, {
              name: preset.name,
              retailers: preset.retailers,
              products,
            })
          }
        />
      </CardRow>
    </section>
  );
}
