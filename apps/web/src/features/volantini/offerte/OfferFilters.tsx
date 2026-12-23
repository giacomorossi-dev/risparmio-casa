// La barra sopra le offerte, ferma in alto mentre si scorre: nome del
// prodotto, insegne, "valide almeno fino al", come raggruppare e, sul
// telefono (dove non ci sono le intestazioni della tabella), come ordinare.

import type { Preset } from '@rc/dc/model';
import { Button, buttonVariants } from '@rc/ui/components/button';
import { Checkbox } from '@rc/ui/components/checkbox';
import { Input } from '@rc/ui/components/input';
import { Popover, PopoverContent, PopoverTrigger } from '@rc/ui/components/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@rc/ui/components/select';
import { cn } from '@rc/ui/lib/utils';
import { ChevronDown, Search, X } from 'lucide-react';
import { useId } from 'react';

import type { OfferFilter } from '../lib/offerFilters.ts';
import type { Grouping, SortKey } from '../lib/offerTable.ts';
import { sortedPresets } from '../lib/presetScope.ts';

const SORTS: { value: SortKey; label: string }[] = [
  { value: 'prezzo', label: 'Prezzo' },
  { value: 'unitario', label: 'Prezzo al kg o l' },
  { value: 'nome', label: 'Nome' },
];

const GROUPINGS: { value: Grouping; label: string }[] = [
  { value: 'ricerca', label: 'Prodotto' },
  { value: 'negozio', label: 'Negozio' },
  { value: 'categoria', label: 'Categoria' },
];

/** Le insegne da mostrare, con le spunte; il pulsante dice quante sono. */
function ShopsMenu({
  shops,
  hidden,
  onChange,
}: {
  shops: readonly string[];
  hidden: ReadonlySet<string>;
  onChange: (hidden: ReadonlySet<string>) => void;
}) {
  const shown = shops.length - shops.filter((s) => hidden.has(s)).length;
  const set = (shop: string, on: boolean) => {
    const next = new Set(hidden);
    if (on) next.delete(shop);
    else next.add(shop);
    onChange(next);
  };
  return (
    <Popover>
      <PopoverTrigger
        className={cn(
          buttonVariants({ variant: 'outline', size: 'sm' }),
          hidden.size > 0 && 'border-primary',
        )}
      >
        Negozi
        <span className="text-muted-foreground tabular-nums">
          {hidden.size === 0 ? 'tutti' : `${shown} su ${shops.length}`}
        </span>
        <ChevronDown aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 gap-0.5 p-1.5">
        <div className="flex gap-1 pb-1">
          <Button variant="ghost" size="xs" onClick={() => onChange(new Set())}>
            Tutti
          </Button>
          <Button variant="ghost" size="xs" onClick={() => onChange(new Set(shops))}>
            Nessuno
          </Button>
        </div>
        {shops.map((shop) => (
          // biome-ignore lint/a11y/noLabelWithoutControl: il controllo è il Checkbox di Base UI, dentro l'etichetta.
          <label
            key={shop}
            className="hover:bg-muted flex cursor-pointer items-center gap-2.5 rounded-sm px-2 py-1.5 text-sm"
          >
            <Checkbox
              aria-label={shop}
              checked={!hidden.has(shop)}
              onCheckedChange={(on) => set(shop, on)}
            />
            {shop}
          </label>
        ))}
      </PopoverContent>
    </Popover>
  );
}

/** Il valore del menu per «tutti i preset» (gli id dei preset sono uuid). */
const ALL_PRESETS = '*';

/** Con due o più preset: le offerte di uno solo, o di tutti. */
function PresetMenu({
  presets,
  preset,
  onPreset,
}: {
  presets: readonly Preset[];
  preset: string | null;
  onPreset: (id: string | null) => void;
}) {
  const items = [
    { value: ALL_PRESETS, label: 'Tutti' },
    ...sortedPresets(presets).map((p) => ({ value: p.id, label: p.name })),
  ];
  return (
    <Select
      items={items}
      value={preset ?? ALL_PRESETS}
      onValueChange={(v) => onPreset(v && v !== ALL_PRESETS ? v : null)}
    >
      <SelectTrigger aria-label="Preset" size="sm">
        <span aria-hidden className="text-muted-foreground">
          Preset:
        </span>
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
  );
}

export function OfferFilters({
  presets,
  preset,
  onPreset,
  shops,
  filter,
  onChange,
  grouping,
  onGrouping,
  withCategories,
}: {
  presets: readonly Preset[];
  /** Il preset scelto, o null per tutti. */
  preset: string | null;
  onPreset: (id: string | null) => void;
  /** Le insegne dei risultati. */
  shops: readonly string[];
  filter: OfferFilter;
  onChange: (next: OfferFilter) => void;
  grouping: Grouping;
  onGrouping: (g: Grouping) => void;
  /** Senza categorie create, il raggruppamento per categoria non c'è. */
  withCategories: boolean;
}) {
  const dateId = useId();
  return (
    <section
      aria-label="Filtri"
      className="bg-background/95 supports-backdrop-filter:bg-background/80 z-20 flex flex-wrap items-center gap-x-3 gap-y-2 border-b py-2.5 backdrop-blur md:sticky md:top-0"
    >
      <div className="relative w-full sm:w-52">
        <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2" />
        <Input
          aria-label="Filtra per nome"
          placeholder="Filtra per nome"
          value={filter.text}
          onChange={(e) => onChange({ ...filter, text: e.target.value })}
          className="h-8 pl-8"
        />
      </div>
      {presets.length > 1 && <PresetMenu presets={presets} preset={preset} onPreset={onPreset} />}
      {shops.length > 1 && (
        <ShopsMenu
          shops={shops}
          hidden={filter.hiddenShops}
          onChange={(hiddenShops) => onChange({ ...filter, hiddenShops })}
        />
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
          className="h-8 w-36"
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
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:ml-auto">
        {/* biome-ignore lint/a11y/useSemanticElements: un gruppo di pulsanti, non un modulo da inviare. */}
        <div role="group" aria-label="Raggruppa per" className="flex items-center gap-1 text-sm">
          <span aria-hidden className="text-muted-foreground mr-1 whitespace-nowrap">
            <span className="sm:hidden">Per</span>
            <span className="max-sm:hidden">Raggruppa per</span>
          </span>
          {GROUPINGS.filter((g) => withCategories || g.value !== 'categoria').map((g) => (
            <Button
              key={g.value}
              size="sm"
              variant={grouping === g.value ? 'secondary' : 'ghost'}
              aria-pressed={grouping === g.value}
              onClick={() => onGrouping(g.value)}
            >
              {g.label}
            </Button>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Sul telefono, dove non ci sono le intestazioni della tabella: come ordinare le offerte. */
export function SortMenu({ sort, onSort }: { sort: SortKey; onSort: (s: SortKey) => void }) {
  return (
    <Select items={SORTS} value={sort} onValueChange={(v) => v && onSort(v as SortKey)}>
      <SelectTrigger aria-label="Ordina per" size="sm">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {SORTS.map((s) => (
          <SelectItem key={s.value} value={s.value}>
            {s.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
