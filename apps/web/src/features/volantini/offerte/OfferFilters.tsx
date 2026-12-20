// I filtri sui risultati: nome del prodotto, insegne, "valide almeno fino al".

import { Button } from '@rc/ui/components/button';
import { Input } from '@rc/ui/components/input';
import { Search, X } from 'lucide-react';
import { useId } from 'react';

import type { OfferFilter } from '../lib/offerFilters.ts';

export function OfferFilters({
  shops,
  filter,
  onChange,
}: {
  /** Le insegne dei risultati. */
  shops: readonly string[];
  filter: OfferFilter;
  onChange: (next: OfferFilter) => void;
}) {
  const dateId = useId();
  const toggle = (shop: string) => {
    const hidden = new Set(filter.hiddenShops);
    if (hidden.has(shop)) hidden.delete(shop);
    else hidden.add(shop);
    onChange({ ...filter, hiddenShops: hidden });
  };
  return (
    <section aria-label="Filtri" className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <div className="relative w-56">
        <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
        <Input
          aria-label="Filtra per nome"
          placeholder="Filtra per nome"
          value={filter.text}
          onChange={(e) => onChange({ ...filter, text: e.target.value })}
          className="h-8 pl-8"
        />
      </div>
      {shops.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          {shops.map((shop) => {
            const shown = !filter.hiddenShops.has(shop);
            return (
              <Button
                key={shop}
                size="sm"
                variant={shown ? 'secondary' : 'ghost'}
                aria-pressed={shown}
                onClick={() => toggle(shop)}
                className={shown ? undefined : 'text-muted-foreground line-through'}
              >
                {shop}
              </Button>
            );
          })}
        </div>
      )}
      <div className="flex items-center gap-2 text-sm">
        <label htmlFor={dateId} className="text-muted-foreground">
          Valide almeno fino al
        </label>
        <Input
          id={dateId}
          type="date"
          value={filter.validUntil ?? ''}
          onChange={(e) => onChange({ ...filter, validUntil: e.target.value || null })}
          className="h-8 w-38"
        />
        {filter.validUntil && (
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Togli la data"
            onClick={() => onChange({ ...filter, validUntil: null })}
          >
            <X />
          </Button>
        )}
      </div>
    </section>
  );
}
