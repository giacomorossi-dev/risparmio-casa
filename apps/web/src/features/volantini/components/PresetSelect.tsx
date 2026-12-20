import type { Retailer } from '@rc/dc/model';
import { byName, countsLabel, type Preset } from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import { Popover, PopoverContent, PopoverTrigger } from '@rc/ui/components/popover';
import { cn } from '@rc/ui/lib/utils';
import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { knownRetailers } from '../lib/retailers.ts';

interface Props {
  presets: Preset[];
  activeId: string | null;
  bySlug: ReadonlyMap<string, Retailer>;
  onSelect: (id: string) => void;
}

export const PresetSelect = ({ presets, activeId, bySlug, onSelect }: Props) => {
  const [open, setOpen] = useState(false);
  const active = presets.find((p) => p.id === activeId);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            className="max-w-64 min-w-0 flex-1 justify-between font-normal sm:min-w-56 sm:flex-none"
          />
        }
      >
        <span className="truncate">{active?.name ?? 'Scegli un preset'}</span>
        <ChevronDown className="h-4 w-4 opacity-60" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-1">
        <div className="max-h-80 overflow-auto">
          {byName(presets).map((p) => (
            <button
              key={p.id}
              type="button"
              className={cn(
                'hover:bg-accent focus-visible:ring-ring w-full rounded-sm px-2 py-2 text-left outline-none focus-visible:ring-2 focus-visible:ring-inset',
                p.id === activeId && 'bg-accent/60',
              )}
              onClick={() => {
                onSelect(p.id);
                setOpen(false);
              }}
            >
              <div className="truncate text-sm font-medium">{p.name}</div>
              <div className="text-muted-foreground truncate text-xs">
                {countsLabel(knownRetailers(p.retailers, bySlug).length, p.products.length)}
              </div>
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
};
