// The active preset on the results page, with what you do with it: pick
// another, edit it, search it.

import type { Retailer } from '@rc/dc/model';
import { countsLabel, formatPrice, type Preset } from '@rc/dc/model';
import { Badge } from '@rc/ui/components/badge';
import { Button } from '@rc/ui/components/button';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@rc/ui/components/card';
import { Spinner } from '@rc/ui/components/spinner';
import { Pencil } from 'lucide-react';
import type { ReactNode } from 'react';
import { knownRetailers } from '../lib/retailers.ts';
import { PresetSelect } from './PresetSelect.tsx';
import { RetailerLogos } from './RetailerLogos.tsx';

interface Props {
  preset: Preset;
  presets: Preset[];
  bySlug: ReadonlyMap<string, Retailer>;
  /** False while the retailer list isn't loaded: names and logos unknown. */
  catalogReady: boolean;
  onSelect: (id: string) => void;
  onEdit: () => void;
  running: boolean;
  /** Why Cerca is disabled; null when the preset can be searched. */
  blocker: string | null;
  /** Downloaded flyers the search reads; null until they are known. */
  downloaded: number | null;
  onSearch: () => void;
  /** Renders below the preset, in the card body (the flyers panel). */
  children?: ReactNode;
}

export const PresetSummary = ({
  preset,
  presets,
  bySlug,
  catalogReady,
  onSelect,
  onEdit,
  running,
  blocker,
  downloaded,
  onSearch,
  children,
}: Props) => {
  const retailers = knownRetailers(preset.retailers, bySlug);
  const retailerCount = catalogReady ? retailers.length : preset.retailers.length;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="min-w-0">
          <PresetSelect
            presets={presets}
            activeId={preset.id}
            bySlug={bySlug}
            onSelect={onSelect}
          />
        </CardTitle>
        <CardDescription>{countsLabel(retailerCount, preset.products.length)}</CardDescription>
        <CardAction className="grid justify-items-end gap-1">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={onEdit} aria-label="Modifica il preset">
              <Pencil />
              <span className="hidden sm:inline">Modifica</span>
            </Button>
            {/* Beside the button: inside it, its "Loading" label would
                become part of the button's name. */}
            {running && <Spinner />}
            <Button onClick={onSearch} disabled={blocker !== null || running}>
              Cerca
            </Button>
          </div>
          {downloaded !== null && downloaded > 0 && (
            <p className="text-muted-foreground text-xs">
              {downloaded === 1
                ? 'cerca in 1 volantino scaricato'
                : `cerca nei ${downloaded} volantini scaricati`}
            </p>
          )}
        </CardAction>
      </CardHeader>
      <CardContent className="grid gap-3">
        {blocker && <p className="text-muted-foreground text-sm">{blocker}</p>}
        {retailers.length > 0 ? (
          <RetailerLogos retailers={retailers} max={8} />
        ) : (
          <p className="text-muted-foreground text-sm">
            {catalogReady ? 'Nessuna insegna.' : 'Elenco delle insegne non ancora disponibile.'}
          </p>
        )}
        {preset.products.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {preset.products.map((p, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: the same product name may be typed twice
              <Badge key={i} variant="secondary">
                {p.name}
                {p.maxPrice !== undefined && ` ≤ ${formatPrice(p.maxPrice)}`}
              </Badge>
            ))}
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">Nessun prodotto.</p>
        )}
        {children}
      </CardContent>
    </Card>
  );
};
