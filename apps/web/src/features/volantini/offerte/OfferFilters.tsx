// La barra sopra le offerte, ferma in alto mentre si scorre: nome del
// prodotto, preset, insegne, "valide almeno fino al" e come raggruppare. Sul
// telefono preset, insegne e data stanno nel pannello «Filtri»; lì, dove non ci
// sono le intestazioni della tabella, c'è anche il menu per ordinare (SortMenu).

import type { Preset } from '@rc/dc/model';
import { Button, buttonVariants } from '@rc/ui/components/button';
import { Checkbox } from '@rc/ui/components/checkbox';
import {
  Drawer,
  DrawerContent,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
} from '@rc/ui/components/drawer';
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
import { ChevronDown, Search, SlidersHorizontal, X } from 'lucide-react';
import { useId, useState } from 'react';

import { PresetMenu } from '../components/PresetMenu.tsx';
import { activeFilterCount, hiddenAmong, type OfferFilter } from '../lib/offerFilters.ts';
import type { Grouping, SortKey } from '../lib/offerTable.ts';
import { useWide } from '../lib/useWide.ts';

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

interface ShopsProps {
  shops: readonly string[];
  /** La prima ricerca non ha ancora risposto: i negozi non si conoscono. */
  loading: boolean;
  hidden: ReadonlySet<string>;
  onChange: (hidden: ReadonlySet<string>) => void;
}

/** Tutti, Nessuno e una spunta per insegna: nel menu Negozi e, sul telefono, nel pannello Filtri. */
function ShopChecks({ shops, loading, hidden, onChange }: ShopsProps) {
  const set = (shop: string, on: boolean) => {
    const next = new Set(hidden);
    if (on) next.delete(shop);
    else next.add(shop);
    onChange(next);
  };
  return (
    <>
      <div className="flex gap-1 pb-1">
        <Button variant="ghost" size="xs" onClick={() => onChange(new Set())}>
          Tutti
        </Button>
        <Button variant="ghost" size="xs" onClick={() => onChange(new Set(shops))}>
          Nessuno
        </Button>
      </div>
      {shops.length === 0 && (
        <p className="text-muted-foreground px-2 py-2 text-sm">
          {loading ? 'Cerco le offerte…' : 'Nessun negozio con offerte.'}
        </p>
      )}
      {shops.map((shop) => (
        // biome-ignore lint/a11y/noLabelWithoutControl: il controllo è il Checkbox di Base UI, dentro l'etichetta.
        <label
          key={shop}
          className="hover:bg-muted flex cursor-pointer items-center gap-2 rounded-sm px-2 py-2 text-sm"
        >
          <Checkbox
            aria-label={shop}
            checked={!hidden.has(shop)}
            onCheckedChange={(on) => set(shop, on)}
          />
          {shop}
        </label>
      ))}
    </>
  );
}

/** Le insegne da mostrare, con le spunte; il pulsante dice quante sono. */
function ShopsMenu(props: ShopsProps) {
  const { shops, hidden } = props;
  const hiddenHere = hiddenAmong(shops, hidden);
  return (
    <Popover>
      <PopoverTrigger
        className={cn(
          buttonVariants({ variant: 'outline', size: 'sm' }),
          hiddenHere > 0 && 'border-primary',
        )}
      >
        Negozi
        <span className="text-muted-foreground tabular-nums">
          {hiddenHere === 0 ? 'tutti' : `${shops.length - hiddenHere} su ${shops.length}`}
        </span>
        <ChevronDown aria-hidden />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 gap-0 p-1">
        <ShopChecks {...props} />
      </PopoverContent>
    </Popover>
  );
}

function NameFilter({ filter, onChange }: Pick<Props, 'filter' | 'onChange'>) {
  return (
    <div className="relative w-full min-w-0 sm:w-52">
      <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-2 size-4 -translate-y-1/2" />
      <Input
        aria-label="Filtra per nome"
        placeholder="Filtra per nome"
        value={filter.text}
        onChange={(e) => onChange({ ...filter, text: e.target.value })}
        className="h-8 pl-8"
      />
    </div>
  );
}

function ValidUntil({ filter, onChange }: Pick<Props, 'filter' | 'onChange'>) {
  const dateId = useId();
  return (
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
  );
}

function GroupingButtons({ grouping, onGrouping }: Pick<Props, 'grouping' | 'onGrouping'>) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: un gruppo di pulsanti, non un modulo da inviare.
    <div role="group" aria-label="Raggruppa per" className="flex items-center gap-1 text-sm">
      <span aria-hidden className="text-muted-foreground mr-1 whitespace-nowrap">
        <span className="sm:hidden">Per</span>
        <span className="max-sm:hidden">Raggruppa per</span>
      </span>
      {GROUPINGS.map((g) => (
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
  );
}

interface Props {
  presets: readonly Preset[];
  /** Il preset scelto, o null per tutti. */
  preset: string | null;
  onPreset: (id: string | null) => void;
  /** Le insegne dei risultati. */
  shops: readonly string[];
  /** La ricerca non ha ancora risposto. */
  loading: boolean;
  filter: OfferFilter;
  onChange: (next: OfferFilter) => void;
  grouping: Grouping;
  onGrouping: (g: Grouping) => void;
}

const BAR =
  'bg-background/95 supports-backdrop-filter:bg-background/80 z-20 border-b py-3 backdrop-blur';

/**
 * Sul telefono la barra tiene solo il nome, «Filtri» e come raggruppare; preset, negozi e
 * data stanno in un pannello dal basso, che vale subito (il pulsante in fondo lo chiude).
 */
function PhoneFilters(props: Props) {
  const { presets, preset, onPreset, filter, onChange } = props;
  const [open, setOpen] = useState(false);
  const active = activeFilterCount(preset, filter, props.shops);
  return (
    <section aria-label="Filtri" className={cn(BAR, 'grid gap-2')}>
      <div className="flex gap-2">
        <NameFilter filter={filter} onChange={onChange} />
        <Button
          variant="outline"
          size="sm"
          className={cn('shrink-0', active > 0 && 'border-primary')}
          onClick={() => setOpen(true)}
        >
          <SlidersHorizontal aria-hidden />
          Filtri
          <span className="text-muted-foreground tabular-nums">
            {active === 0 ? 'nessuno' : `${active} attiv${active === 1 ? 'o' : 'i'}`}
          </span>
        </Button>
      </div>
      <GroupingButtons grouping={props.grouping} onGrouping={props.onGrouping} />
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent>
          <DrawerHeader>
            <DrawerTitle>Filtri</DrawerTitle>
          </DrawerHeader>
          <div className="grid min-h-0 gap-6 overflow-y-auto p-4">
            <PresetMenu presets={presets} preset={preset} onPreset={onPreset} />
            <div className="grid gap-2">
              <p className="text-sm font-medium">Negozi</p>
              <div className="grid">
                <ShopChecks
                  shops={props.shops}
                  loading={props.loading}
                  hidden={filter.hiddenShops}
                  onChange={(hiddenShops) => onChange({ ...filter, hiddenShops })}
                />
              </div>
            </div>
            <ValidUntil filter={filter} onChange={onChange} />
          </div>
          <DrawerFooter className="flex-row">
            {/* Spegnendosi tiene il fuoco (senza, Chrome lo toglie a un pulsante disattivato); senza
                l'attributo `disabled` l'aspetto spento lo dà `aria-disabled`. */}
            <Button
              variant="ghost"
              disabled={active === 0}
              focusableWhenDisabled
              className="aria-disabled:opacity-50"
              onClick={() => {
                onPreset(null);
                onChange({ ...filter, hiddenShops: new Set(), validUntil: null });
              }}
            >
              Togli i filtri
            </Button>
            <Button className="flex-1" onClick={() => setOpen(false)}>
              Mostra le offerte
            </Button>
          </DrawerFooter>
        </DrawerContent>
      </Drawer>
    </section>
  );
}

export function OfferFilters(props: Props) {
  const wide = useWide('md');
  if (!wide) return <PhoneFilters {...props} />;
  const { presets, preset, onPreset, shops, loading, filter, onChange } = props;
  return (
    <section
      aria-label="Filtri"
      className={cn(BAR, 'flex flex-wrap items-center gap-x-3 gap-y-2 md:sticky md:top-0')}
    >
      <NameFilter filter={filter} onChange={onChange} />
      <PresetMenu presets={presets} preset={preset} onPreset={onPreset} />
      <ShopsMenu
        shops={shops}
        loading={loading}
        hidden={filter.hiddenShops}
        onChange={(hiddenShops) => onChange({ ...filter, hiddenShops })}
      />
      <ValidUntil filter={filter} onChange={onChange} />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 sm:ml-auto">
        <GroupingButtons grouping={props.grouping} onGrouping={props.onGrouping} />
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
