// The flyers a search read, as a row of covers: untick one to hide its
// products from the results (for this search only). On phones the row starts
// closed, so the results come first.

import type { Flyer } from '@rc/dc/model';
import { flyerLabel } from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import { Checkbox } from '@rc/ui/components/checkbox';
import { cn } from '@rc/ui/lib/utils';
import { ChevronRight } from 'lucide-react';
import { useId, useState } from 'react';

interface Props {
  flyers: Flyer[];
  /** URLs of the flyers left out. */
  excluded: ReadonlySet<string>;
  onToggle: (url: string, included: boolean) => void;
  onAll: () => void;
}

export const FlyerStrip = ({ flyers, excluded, onToggle, onAll }: Props) => {
  const chosen = flyers.filter((f) => !excluded.has(f.url ?? '')).length;
  const label = `Volantini (${chosen} di ${flyers.length})`;
  const [open, setOpen] = useState(false);
  const listId = useId();
  return (
    <fieldset aria-label={label} className="grid min-w-0 gap-2">
      <div className="flex items-center justify-between gap-2">
        <p className="font-medium text-sm max-sm:hidden">{label}</p>
        <Button
          variant="ghost"
          size="sm"
          className="-ml-2 sm:hidden"
          aria-expanded={open}
          aria-controls={listId}
          onClick={() => setOpen(!open)}
        >
          <ChevronRight className={cn('transition-transform', open && 'rotate-90')} />
          {label}
        </Button>
        <Button variant="ghost" size="sm" onClick={onAll} disabled={excluded.size === 0}>
          Tutti
        </Button>
      </div>
      <ul id={listId} className={cn('flex gap-2 overflow-x-auto pb-1', !open && 'max-sm:hidden')}>
        {flyers.map((f) => {
          const url = f.url ?? '';
          const included = !excluded.has(url);
          const found = f.products?.length ?? 0;
          return (
            <li key={url} className="shrink-0">
              {/* biome-ignore lint/a11y/noLabelWithoutControl: the Checkbox inside is a Base UI control, not a native input */}
              <label
                className={cn(
                  'flex w-32 cursor-pointer flex-col gap-1 rounded-lg border p-2 text-xs transition-opacity',
                  !included && 'opacity-50',
                )}
              >
                {f.imageUrl ? (
                  <img
                    src={f.imageUrl}
                    alt=""
                    loading="lazy"
                    className="h-28 w-full rounded bg-muted object-cover object-top"
                  />
                ) : (
                  <div className="h-28 w-full rounded bg-muted" />
                )}
                <span className="flex items-center gap-1.5">
                  <Checkbox
                    checked={included}
                    aria-label={`Includi ${flyerLabel(f.name, f.title)}`}
                    onCheckedChange={(checked) => onToggle(url, checked)}
                  />
                  <span className="truncate font-medium">{f.name}</span>
                </span>
                {f.title && <span className="truncate">{f.title}</span>}
                {f.validity && <span className="truncate text-muted-foreground">{f.validity}</span>}
                {f.distance && <span className="text-muted-foreground">{f.distance}</span>}
                <span className="text-muted-foreground">
                  {found} prodott{found === 1 ? 'o' : 'i'}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
};
