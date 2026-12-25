// Il pannello delle categorie: "Tutti", "Senza categoria" e le categorie, ognuna
// col numero dei suoi prodotti; toccarne una filtra la tabella. Ogni categoria
// ha il menu ⋯ (Modifica, Elimina). Lo stesso pannello sta a sinistra sul
// computer e in un drawer sul telefono.

import {
  EXAMPLE_CATEGORIES,
  MAX_CATEGORIES,
  type ProductCategory,
  randomId,
  sortedCategories,
} from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@rc/ui/components/dropdown-menu';
import { ScrollArea } from '@rc/ui/components/scroll-area';
import { cn } from '@rc/ui/lib/utils';
import { CircleDashed, Ellipsis, Layers, Pencil, Plus, Trash2 } from 'lucide-react';
import { type ReactNode, type Ref, useRef } from 'react';

import { CategoryBadge } from '../components/CategoryBadge.tsx';
import {
  ALL_PRODUCTS,
  categoryCounts,
  shownFilter,
  WITHOUT_CATEGORY,
} from '../lib/categoryProducts.ts';
import { useVolantini } from '../lib/useVolantini.tsx';

const PLAIN_MARK =
  'bg-muted text-muted-foreground inline-grid size-6 shrink-0 place-items-center rounded-full';

function FilterButton({
  mark,
  label,
  count,
  pressed,
  onPress,
}: {
  mark: ReactNode;
  label: string;
  count: number;
  pressed: boolean;
  onPress: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      aria-label={`${label}, ${count} ${count === 1 ? 'prodotto' : 'prodotti'}`}
      onClick={onPress}
      className="hover:bg-muted focus-visible:ring-ring aria-pressed:bg-primary/10 aria-pressed:text-foreground flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-2 text-left outline-none focus-visible:ring-2 aria-pressed:font-semibold"
    >
      {mark}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="text-muted-foreground text-xs tabular-nums">{count}</span>
    </button>
  );
}

function CategoryRow({
  category,
  count,
  pressed,
  onPress,
  onEdit,
  onDelete,
}: {
  category: ProductCategory;
  count: number;
  pressed: boolean;
  onPress: () => void;
  onEdit: (from: HTMLElement | null) => void;
  onDelete: (from: HTMLElement | null) => void;
}) {
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <li className="flex min-w-0 items-center gap-1">
      <FilterButton
        mark={<CategoryBadge category={category} />}
        label={category.name}
        count={count}
        pressed={pressed}
        onPress={onPress}
      />
      <DropdownMenu>
        <DropdownMenuTrigger
          ref={trigger}
          render={
            <Button variant="ghost" size="icon-sm" aria-label={`Azioni per ${category.name}`} />
          }
        >
          <Ellipsis />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => onEdit(trigger.current)}>
            <Pencil /> Modifica
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onClick={() => onDelete(trigger.current)}>
            <Trash2 /> Elimina
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

export function CategoryPanel({
  products,
  filter,
  onFilter,
  onEdit,
  onDelete,
  newButtonRef,
  className,
}: {
  products: readonly string[];
  filter: string;
  onFilter: (filter: string) => void;
  /** `c` null: una categoria nuova. `from`: dove rimettere il focus. */
  onEdit: (c: ProductCategory | null, from: HTMLElement | null) => void;
  onDelete: (c: ProductCategory, from: HTMLElement | null) => void;
  newButtonRef?: Ref<HTMLButtonElement>;
  className?: string;
}) {
  const { categories, changeCategories } = useVolantini();
  const list = sortedCategories(categories.list);
  const counts = categoryCounts(products, categories);
  const assigned = [...counts.values()].reduce((a, b) => a + b, 0);
  const shown = shownFilter(filter, categories);

  // Il pulsante premuto sparisce: il fuoco va su «Nuova categoria», che resta.
  const newRef = useRef<HTMLButtonElement | null>(null);
  const addExamples = () => {
    newRef.current?.focus();
    changeCategories((c) => ({
      ...c,
      list: [...c.list, ...EXAMPLE_CATEGORIES.map((e) => ({ ...e, id: randomId() }))],
    }));
  };

  return (
    <div className={cn('flex min-h-0 flex-col', className)}>
      <div className="border-b p-2">
        {categories.list.length < MAX_CATEGORIES ? (
          <Button
            ref={(el) => {
              newRef.current = el;
              if (typeof newButtonRef === 'function') newButtonRef(el);
              else if (newButtonRef) newButtonRef.current = el;
            }}
            variant="outline"
            size="sm"
            className="w-full"
            onClick={(e) => onEdit(null, e.currentTarget)}
          >
            <Plus /> Nuova categoria
          </Button>
        ) : (
          <p className="text-muted-foreground px-1 text-sm">
            Al massimo {MAX_CATEGORIES} categorie.
          </p>
        )}
      </div>
      <ScrollArea className="min-h-0 flex-1">
        <nav aria-label="Categorie" className="grid gap-1 p-2">
          <FilterButton
            mark={
              <span aria-hidden className={PLAIN_MARK}>
                <Layers className="size-3.5" />
              </span>
            }
            label="Tutti"
            count={products.length}
            pressed={shown === ALL_PRODUCTS}
            onPress={() => onFilter(ALL_PRODUCTS)}
          />
          <FilterButton
            mark={
              <span aria-hidden className={PLAIN_MARK}>
                <CircleDashed className="size-3.5" />
              </span>
            }
            label="Senza categoria"
            count={products.length - assigned}
            pressed={shown === WITHOUT_CATEGORY}
            onPress={() => onFilter(WITHOUT_CATEGORY)}
          />
          {list.length > 0 && (
            <ul className="mt-2 grid min-w-0 gap-1 border-t pt-2">
              {list.map((c) => (
                <CategoryRow
                  key={c.id}
                  category={c}
                  count={counts.get(c.id) ?? 0}
                  pressed={shown === c.id}
                  onPress={() => onFilter(c.id)}
                  onEdit={(from) => onEdit(c, from)}
                  onDelete={(from) => onDelete(c, from)}
                />
              ))}
            </ul>
          )}
        </nav>
        {list.length === 0 && (
          <div className="grid gap-2 border-t p-2 pt-3">
            <p className="text-muted-foreground px-1 text-sm">
              Ancora nessuna categoria. Puoi partire da quelle di esempio e cambiarle dopo.
            </p>
            <Button size="sm" onClick={addExamples}>
              Aggiungi le categorie di esempio
            </Button>
          </div>
        )}
      </ScrollArea>
    </div>
  );
}
