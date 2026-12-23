// Il riquadro di un preset nella pagina Preset: nome, Modifica, negozi e prodotti.

import type { Preset } from '@rc/dc/model';
import { Button, buttonVariants } from '@rc/ui/components/button';
import { cn } from '@rc/ui/lib/utils';
import { Link } from '@tanstack/react-router';
import { Pencil, Tags } from 'lucide-react';
import { type ReactNode, useId } from 'react';

import { DISPLAY } from '../components/Price.tsx';
import { RetailerLogo } from '../components/RetailerLogo.tsx';
import { knownRetailers } from '../lib/retailers.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { RuleBar } from '../offerte/RuleBar.tsx';

/** Una riga etichettata del riquadro. */
function CardRow({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5 sm:grid-cols-[6rem_1fr] sm:items-start sm:gap-x-6">
      <span id={id} className={cn(DISPLAY, 'text-lg leading-tight font-semibold sm:pt-1')}>
        {label}
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function PresetCard({ preset, onEdit }: { preset: Preset; onEdit: () => void }) {
  const v = useVolantini();
  const ids = { title: useId(), shops: useId(), products: useId() };
  const retailers = knownRetailers(preset.retailers, v.catalog.bySlug);
  return (
    <section
      aria-labelledby={ids.title}
      className="bg-muted/70 grid max-w-4xl gap-5 rounded-2xl p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id={ids.title} className={cn(DISPLAY, 'text-3xl leading-none font-bold')}>
          {preset.name}
        </h3>
        <Button variant="ghost" size="sm" onClick={onEdit}>
          <Pencil /> Modifica
        </Button>
      </div>
      <CardRow label="Negozi" id={ids.shops}>
        {retailers.length === 0 ? (
          <Button variant="outline" size="sm" onClick={onEdit}>
            Scegli i negozi
          </Button>
        ) : (
          <ul
            aria-labelledby={ids.shops}
            className="flex flex-wrap gap-x-3.5 gap-y-2 sm:gap-x-5 sm:pt-1"
          >
            {retailers.map((r) => (
              <li
                key={r.slug}
                className="inline-flex items-center gap-1.5 text-xs sm:gap-2 sm:text-sm"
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
        <div className="grid gap-2">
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
          <Link
            to="/volantini/categorie"
            className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'justify-self-start')}
          >
            <Tags /> Categorie
          </Link>
        </div>
      </CardRow>
    </section>
  );
}
