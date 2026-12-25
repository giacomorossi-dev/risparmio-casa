// La finestrella di una categoria, nuova o da cambiare: icona e nome su una
// riga (la griglia delle icone si apre solo toccando l'icona), sotto i colori,
// in fondo Annulla e Salva. Si cancella dal menu ⋯ del pannello.

import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  MAX_CATEGORY_NAME,
  type ProductCategory,
  randomId,
  sameCategoryName,
  upsertCategory,
} from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@rc/ui/components/dialog';
import { Input } from '@rc/ui/components/input';
import { Label } from '@rc/ui/components/label';
import { Popover, PopoverContent, PopoverTrigger } from '@rc/ui/components/popover';
import { cn } from '@rc/ui/lib/utils';
import { Check } from 'lucide-react';
import { type RefObject, useId, useRef, useState } from 'react';
import { categoryStyle } from '../components/CategoryBadge.tsx';
import { CATEGORY_ICON } from '../components/categoryIcons.ts';
import { useVolantini } from '../lib/useVolantini.tsx';

export const NAME_TAKEN = "C'è già una categoria con questo nome.";

const FOCUS_WITHIN = 'has-focus-visible:ring-2 has-focus-visible:ring-ring';
const capitalized = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function EditorBody({
  category,
  nameRef,
  onDone,
  onSaved,
}: {
  category: ProductCategory | null;
  nameRef: RefObject<HTMLInputElement | null>;
  onDone: () => void;
  onSaved?: ((saved: ProductCategory) => void) | undefined;
}) {
  const { categories, changeCategories } = useVolantini();
  const ids = { name: useId(), error: useId(), icons: useId(), colors: useId() };
  const [initial] = useState<ProductCategory>(() => {
    if (category) return category;
    const used = new Set(categories.list.map((c) => c.color));
    const color = CATEGORY_COLORS.find((c) => !used.has(c)) ?? 'grigio';
    return { id: randomId(), name: '', icon: 'tag', color };
  });
  const [name, setName] = useState(initial.name);
  const [icon, setIcon] = useState(initial.icon);
  const [color, setColor] = useState(initial.color);
  const [tried, setTried] = useState(false);
  const [iconsOpen, setIconsOpen] = useState(false);
  const taken = categories.list.some((o) => o.id !== initial.id && sameCategoryName(o.name, name));
  const error = name.trim() === '' ? 'Scrivi un nome.' : taken ? NAME_TAKEN : null;
  const { Icon, label: iconLabel } = CATEGORY_ICON[icon];

  return (
    <form
      className="grid gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        // Gli eventi di React risalgono anche attraverso i portali.
        e.stopPropagation();
        setTried(true);
        if (error) return;
        const saved = { ...initial, name: name.trim(), icon, color };
        changeCategories((c) => upsertCategory(c, saved));
        onSaved?.(saved);
        onDone();
      }}
    >
      <div className="flex items-center gap-2">
        <Popover open={iconsOpen} onOpenChange={setIconsOpen}>
          <PopoverTrigger
            aria-label={`Icona: ${iconLabel}`}
            className="focus-visible:ring-ring grid size-10 shrink-0 place-items-center rounded-full outline-none focus-visible:ring-2"
            style={categoryStyle(color)}
          >
            <Icon aria-hidden className="size-5" />
          </PopoverTrigger>
          <PopoverContent align="start" className="w-[min(22rem,calc(100vw-2rem))] p-2">
            <fieldset>
              <legend className="sr-only">Icona</legend>
              <div className="grid grid-cols-7 gap-1 sm:grid-cols-8">
                {CATEGORY_ICONS.map((key) => {
                  const { Icon: Choice, label } = CATEGORY_ICON[key];
                  return (
                    <label
                      key={key}
                      title={label}
                      className={cn(
                        'relative grid aspect-square cursor-pointer place-items-center rounded-md',
                        FOCUS_WITHIN,
                        icon !== key && 'hover:bg-muted',
                      )}
                      style={icon === key ? categoryStyle(color) : undefined}
                    >
                      <input
                        type="radio"
                        name={ids.icons}
                        value={key}
                        aria-label={label}
                        checked={icon === key}
                        // Le frecce cambiano la scelta senza chiudere (i loro clic
                        // hanno detail 0); chiudono un clic vero, Invio e Spazio.
                        onChange={() => setIcon(key)}
                        onClick={(e) => {
                          if (e.detail > 0) setIconsOpen(false);
                        }}
                        onKeyDown={(e) => {
                          if (e.key !== 'Enter' && e.key !== ' ') return;
                          e.preventDefault();
                          setIcon(key);
                          setIconsOpen(false);
                        }}
                        className="absolute inset-0 cursor-pointer opacity-0"
                      />
                      <Choice aria-hidden className="size-4.5" />
                    </label>
                  );
                })}
              </div>
            </fieldset>
          </PopoverContent>
        </Popover>
        <Label htmlFor={ids.name} className="sr-only">
          Nome
        </Label>
        <Input
          ref={nameRef}
          id={ids.name}
          value={name}
          maxLength={MAX_CATEGORY_NAME}
          placeholder="Nome della categoria"
          aria-invalid={(tried && error !== null) || undefined}
          aria-describedby={tried && error ? ids.error : undefined}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      {tried && error && (
        <p id={ids.error} className="text-destructive -mt-2 text-xs">
          {error}
        </p>
      )}
      <fieldset>
        <legend className="sr-only">Colore</legend>
        <div className="flex flex-wrap gap-2">
          {CATEGORY_COLORS.map((key) => (
            <label
              key={key}
              title={capitalized(key)}
              className={cn(
                'relative grid size-7 cursor-pointer place-items-center rounded-full border border-black/10 has-focus-visible:ring-offset-2 dark:border-white/15',
                FOCUS_WITHIN,
              )}
              style={categoryStyle(key)}
            >
              <input
                type="radio"
                name={ids.colors}
                value={key}
                aria-label={capitalized(key)}
                checked={color === key}
                onChange={() => setColor(key)}
                className="absolute inset-0 cursor-pointer opacity-0"
              />
              {color === key && <Check aria-hidden className="size-3.5" />}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onDone}>
          Annulla
        </Button>
        <Button type="submit">Salva</Button>
      </div>
    </form>
  );
}

/**
 * `category` null: una categoria nuova. `finalFocus`: dove torna il focus alla
 * chiusura.
 */
export function CategoryEditor({
  category,
  open,
  onOpenChange,
  finalFocus,
  onSaved,
}: {
  category: ProductCategory | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  finalFocus: () => HTMLElement | null;
  /** Dopo Salva, con la categoria salvata (la finestra del prodotto la sceglie). */
  onSaved?: (saved: ProductCategory) => void;
}) {
  // Si apre sul nome: per una categoria nuova è la prima cosa da scrivere.
  const nameRef = useRef<HTMLInputElement>(null);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md" initialFocus={nameRef} finalFocus={finalFocus}>
        <DialogHeader>
          <DialogTitle className="vl-display text-2xl font-bold">
            {category ? 'Modifica categoria' : 'Nuova categoria'}
          </DialogTitle>
        </DialogHeader>
        {/* La finestra smonta il contenuto quando è chiusa: ogni apertura riparte da capo. */}
        <EditorBody
          key={category?.id ?? 'nuova'}
          category={category}
          nameRef={nameRef}
          onDone={() => onOpenChange(false)}
          onSaved={onSaved}
        />
      </DialogContent>
    </Dialog>
  );
}
