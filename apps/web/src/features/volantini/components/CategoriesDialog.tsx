// La finestra delle categorie dei prodotti: crearle, cambiarle, cancellarle e,
// sotto, dare una categoria a ogni prodotto dei preset in un colpo solo.
// Ogni modifica si salva subito: le categorie valgono per tutti i preset.

import {
  assignCategory,
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  categoryOf,
  EXAMPLE_CATEGORIES,
  MAX_CATEGORIES,
  MAX_CATEGORY_NAME,
  type ProductCategory,
  productKey,
  randomId,
  removeCategory,
  sameCategoryName,
  sortedCategories,
  upsertCategory,
} from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@rc/ui/components/dialog';
import { Input } from '@rc/ui/components/input';
import { Label } from '@rc/ui/components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@rc/ui/components/select';
import { cn } from '@rc/ui/lib/utils';
import { Check, Pencil, Plus, Trash2 } from 'lucide-react';
import { useId, useMemo, useState } from 'react';

import { useVolantini } from '../lib/useVolantini.tsx';
import { CategoryBadge, categoryStyle } from './CategoryBadge.tsx';
import { CATEGORY_ICON } from './categoryIcons.ts';

export const NAME_TAKEN = "C'è già una categoria con questo nome.";
/** Il valore di "nessuna categoria" nei menu: un id vero non è mai vuoto. */
export const NONE = '';

const capitalized = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Il modulo di una categoria, nuova o da cambiare. */
function CategoryForm({
  initial,
  others,
  onSave,
  onCancel,
}: {
  initial: ProductCategory;
  others: readonly ProductCategory[];
  onSave: (c: ProductCategory) => void;
  onCancel: () => void;
}) {
  const ids = { name: useId(), icon: useId(), color: useId() };
  const [name, setName] = useState(initial.name);
  const [icon, setIcon] = useState(initial.icon);
  const [color, setColor] = useState(initial.color);
  const [tried, setTried] = useState(false);
  const taken = others.some((o) => sameCategoryName(o.name, name));
  const error = name.trim() === '' ? 'Scrivi un nome.' : taken ? NAME_TAKEN : null;
  return (
    <form
      aria-label={initial.name ? `Modifica ${initial.name}` : 'Nuova categoria'}
      className="bg-muted/50 grid gap-4 rounded-lg border p-3"
      onSubmit={(e) => {
        e.preventDefault();
        // La finestra sta in un portale, ma gli eventi di React risalgono lo stesso:
        // nell'editor del preset arriverebbero al suo form e lo salverebbero.
        e.stopPropagation();
        setTried(true);
        if (!error) onSave({ ...initial, name: name.trim(), icon, color });
      }}
    >
      <div className="grid gap-1.5">
        <Label htmlFor={ids.name}>Nome</Label>
        <Input
          id={ids.name}
          value={name}
          maxLength={MAX_CATEGORY_NAME}
          aria-invalid={(tried && error !== null) || undefined}
          onChange={(e) => setName(e.target.value)}
        />
        {tried && error && <p className="text-destructive text-xs">{error}</p>}
      </div>
      <fieldset className="grid gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">Icona</legend>
        <div className="flex flex-wrap gap-1">
          {CATEGORY_ICONS.map((key) => {
            const { Icon, label } = CATEGORY_ICON[key];
            return (
              <label
                key={key}
                title={label}
                className={cn(
                  'has-focus-visible:ring-ring relative grid size-9 cursor-pointer place-items-center rounded-md border border-transparent has-focus-visible:ring-2',
                  icon === key ? 'border-foreground/40' : 'hover:bg-muted',
                )}
                style={icon === key ? categoryStyle(color) : undefined}
              >
                <input
                  type="radio"
                  name={ids.icon}
                  value={key}
                  aria-label={label}
                  checked={icon === key}
                  onChange={() => setIcon(key)}
                  className="absolute inset-0 cursor-pointer opacity-0"
                />
                <Icon aria-hidden className="size-4.5" />
              </label>
            );
          })}
        </div>
      </fieldset>
      <fieldset className="grid gap-1.5">
        <legend className="mb-1.5 text-sm font-medium">Colore</legend>
        <div className="flex flex-wrap gap-1.5">
          {CATEGORY_COLORS.map((key) => (
            <label
              key={key}
              title={capitalized(key)}
              className="has-focus-visible:ring-ring relative grid size-8 cursor-pointer place-items-center rounded-full border border-black/10 has-focus-visible:ring-2 has-focus-visible:ring-offset-2 dark:border-white/15"
              style={categoryStyle(key)}
            >
              <input
                type="radio"
                name={ids.color}
                value={key}
                aria-label={capitalized(key)}
                checked={color === key}
                onChange={() => setColor(key)}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
              {color === key && <Check aria-hidden className="size-4" />}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" size="sm" onClick={onCancel}>
          Annulla
        </Button>
        <Button type="submit" size="sm">
          Salva
        </Button>
      </div>
    </form>
  );
}

/** Una categoria nell'elenco: si cambia, si cancella (con conferma). */
function CategoryRow({
  category,
  onEdit,
  onRemove,
}: {
  category: ProductCategory;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const [confirming, setConfirming] = useState(false);
  if (confirming)
    return (
      <li className="bg-destructive/5 grid gap-2 rounded-lg border px-3 py-2.5">
        <p>Cancellare «{category.name}»? I suoi prodotti restano senza categoria.</p>
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => setConfirming(false)}>
            Annulla
          </Button>
          <Button variant="destructive" size="sm" onClick={onRemove}>
            Sì, cancella
          </Button>
        </div>
      </li>
    );
  return (
    <li className="flex items-center gap-2 py-1">
      <CategoryBadge category={category} withName className="flex-1 font-medium" />
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Modifica ${category.name}`}
        onClick={onEdit}
      >
        <Pencil />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={`Cancella ${category.name}`}
        className="text-destructive"
        onClick={() => setConfirming(true)}
      >
        <Trash2 />
      </Button>
    </li>
  );
}

/** Il menu della categoria di un prodotto: "Nessuna" e le categorie. */
export function CategorySelect({
  value,
  onChange,
  label,
  id,
  size = 'sm',
}: {
  value: string | null;
  onChange: (id: string | null) => void;
  label?: string;
  id?: string;
  size?: 'sm' | 'default';
}) {
  const { categories } = useVolantini();
  const list = sortedCategories(categories.list);
  const items = [
    { value: NONE, label: 'Nessuna' },
    ...list.map((c) => ({ value: c.id, label: c.name })),
  ];
  const known = value !== null && list.some((c) => c.id === value);
  return (
    <Select
      items={items}
      value={known ? value : NONE}
      onValueChange={(v) => onChange(v === null || v === NONE ? null : v)}
    >
      <SelectTrigger id={id} aria-label={label} size={size} className="min-w-40">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={NONE}>Nessuna</SelectItem>
        {list.map((c) => (
          <SelectItem key={c.id} value={c.id}>
            <CategoryBadge category={c} withName />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function CategoriesDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { categories, changeCategories, presets } = useVolantini();
  const [editing, setEditing] = useState<ProductCategory | null>(null);
  const titleId = useId();
  const productsId = useId();
  const list = sortedCategories(categories.list);
  // I prodotti di tutti i preset, una volta sola per nome, in ordine alfabetico.
  const products = useMemo(() => {
    const byKey = new Map<string, string>();
    for (const p of presets.flatMap((x) => x.products)) {
      if (!byKey.has(productKey(p.name))) byKey.set(productKey(p.name), p.name);
    }
    return [...byKey.values()].sort((a, b) => a.localeCompare(b, 'it'));
  }, [presets]);
  const isNew = editing !== null && !categories.list.some((c) => c.id === editing.id);

  const startNew = () => {
    const used = new Set(categories.list.map((c) => c.color));
    const color =
      CATEGORY_COLORS.find((c) => !used.has(c)) ??
      CATEGORY_COLORS[categories.list.length % CATEGORY_COLORS.length] ??
      'grigio';
    setEditing({ id: randomId(), name: '', icon: 'tag', color });
  };
  const addExamples = () =>
    changeCategories((c) => ({
      ...c,
      list: [...c.list, ...EXAMPLE_CATEGORIES.map((e) => ({ ...e, id: randomId() }))],
    }));
  const form = (initial: ProductCategory) => (
    <CategoryForm
      key={initial.id}
      initial={initial}
      others={categories.list.filter((c) => c.id !== initial.id)}
      onCancel={() => setEditing(null)}
      onSave={(cat) => {
        changeCategories((c) => upsertCategory(c, cat));
        setEditing(null);
      }}
    />
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o) setEditing(null);
        onOpenChange(o);
      }}
    >
      <DialogContent
        aria-labelledby={titleId}
        className="flex max-h-[calc(100dvh-2rem)] flex-col sm:max-w-lg"
      >
        <DialogHeader>
          <DialogTitle id={titleId} className="vl-display text-2xl font-bold">
            Categorie
          </DialogTitle>
          <DialogDescription>
            Raggruppano i prodotti nelle Offerte e negli scontrini della Lista della spesa.
          </DialogDescription>
        </DialogHeader>
        <div className="-mx-4 grid gap-6 overflow-y-auto px-4 pb-1">
          <section className="grid gap-3">
            {list.length === 0 && !isNew ? (
              <div className="grid justify-items-start gap-2 rounded-lg border border-dashed p-4">
                <p className="text-muted-foreground">
                  Ancora nessuna categoria. Puoi partire da quelle di esempio (Alimenti, Bevande,
                  Surgelati, Pulizia casa, Igiene personale, Animali) e cambiarle dopo.
                </p>
                <Button size="sm" onClick={addExamples}>
                  Aggiungi le categorie di esempio
                </Button>
              </div>
            ) : (
              list.length > 0 && (
                <ul aria-label="Le tue categorie" className="grid gap-1">
                  {list.map((c) =>
                    editing?.id === c.id ? (
                      <li key={c.id}>{form(editing)}</li>
                    ) : (
                      <CategoryRow
                        key={c.id}
                        category={c}
                        onEdit={() => setEditing(c)}
                        onRemove={() => changeCategories((x) => removeCategory(x, c.id))}
                      />
                    ),
                  )}
                </ul>
              )
            )}
            {isNew && editing && form(editing)}
            {!editing && categories.list.length < MAX_CATEGORIES && (
              <Button variant="outline" size="sm" className="justify-self-start" onClick={startNew}>
                <Plus /> Nuova categoria
              </Button>
            )}
          </section>
          {list.length > 0 && products.length > 0 && (
            <section aria-labelledby={productsId} className="grid gap-2">
              <h3 id={productsId} className="vl-display text-xl font-bold">
                Prodotti
              </h3>
              <ul className="grid gap-1.5">
                {products.map((name) => (
                  <li key={productKey(name)} className="flex items-center gap-3">
                    <span className="min-w-0 flex-1 truncate">{name}</span>
                    <CategorySelect
                      label={`Categoria di ${name}`}
                      value={categoryOf(categories, name)?.id ?? null}
                      onChange={(id) => changeCategories((c) => assignCategory(c, name, id))}
                    />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
