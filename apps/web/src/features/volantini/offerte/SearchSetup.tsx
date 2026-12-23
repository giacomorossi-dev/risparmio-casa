// "Cosa cerco": il preset (un menu), i suoi negozi e i suoi prodotti.

import { Button, buttonVariants } from '@rc/ui/components/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@rc/ui/components/select';
import { cn } from '@rc/ui/lib/utils';
import { Link } from '@tanstack/react-router';
import { Pencil, Plus, Tags } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';

import { DISPLAY } from '../components/Price.tsx';
import { RetailerLogo } from '../components/RetailerLogo.tsx';
import { sortedPresets } from '../lib/presetScope.ts';
import { knownRetailers } from '../lib/retailers.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { RuleBar } from './RuleBar.tsx';

/** Una riga etichettata del riquadro. */
function SetupRow({ label, id, children }: { label: string; id: string; children: ReactNode }) {
  return (
    <div className="grid gap-1.5 sm:grid-cols-[6rem_1fr] sm:items-start sm:gap-x-6">
      <span id={id} className={cn(DISPLAY, 'text-lg leading-tight font-semibold sm:pt-1')}>
        {label}
      </span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export function SearchSetup({
  onEditPreset,
  onNewPreset,
}: {
  onEditPreset: (id: string) => void;
  onNewPreset: () => void;
}) {
  const v = useVolantini();
  const ids = { preset: useId(), shops: useId(), products: useId() };
  // Il preset mostrato qui: non decide più cosa si cerca (si cerca in tutti).
  const [shown, setShown] = useState<string | null>(null);
  const active = v.presets.find((p) => p.id === shown) ?? sortedPresets(v.presets)[0];
  if (!active) return null;
  const retailers = knownRetailers(active.retailers, v.catalog.bySlug);
  const items = [...v.presets]
    .sort((a, b) => a.name.localeCompare(b.name, 'it'))
    .map((p) => ({ value: p.id, label: p.name }));
  return (
    <section aria-label="Cosa cerco" className="bg-muted/70 grid gap-5 rounded-2xl p-5 sm:p-6">
      <SetupRow label="Preset" id={ids.preset}>
        <div className="flex flex-wrap items-center gap-2">
          <Select items={items} value={active.id} onValueChange={(id) => id && setShown(id)}>
            <SelectTrigger aria-labelledby={ids.preset} className="bg-background min-w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {items.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="ghost" size="sm" onClick={() => onEditPreset(active.id)}>
            <Pencil /> Modifica
          </Button>
          <Button variant="ghost" size="sm" onClick={onNewPreset}>
            <Plus /> Nuovo preset
          </Button>
        </div>
      </SetupRow>
      <SetupRow label="Negozi" id={ids.shops}>
        {retailers.length === 0 ? (
          <Button variant="outline" size="sm" onClick={() => onEditPreset(active.id)}>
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
      </SetupRow>
      <SetupRow label="Prodotti" id={ids.products}>
        <div className="grid gap-2">
          <RuleBar
            labelledBy={ids.products}
            previewIn={active.retailers}
            rules={active.products}
            onChange={(products) =>
              v.updatePreset(active.id, {
                name: active.name,
                retailers: active.retailers,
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
      </SetupRow>
    </section>
  );
}
