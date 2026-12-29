// La finestrella di una categoria dei Volantini, nuova o da cambiare: quella comune
// (`components/category/CategoryEditorDialog.tsx`) col nome unico tra le categorie dei
// prodotti e il salvataggio in `useVolantini`. Si cancella dal menu ⋯ del pannello.

import {
  CATEGORY_COLORS,
  type ProductCategory,
  randomId,
  sameCategoryName,
  upsertCategory,
} from '@rc/dc/model';
import { useMemo } from 'react';

import { CategoryEditorDialog } from '../../../components/category/CategoryEditorDialog.tsx';
import { useVolantini } from '../lib/useVolantini.tsx';

export const NAME_TAKEN = "C'è già una categoria con questo nome.";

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
  const { categories, changeCategories } = useVolantini();
  // Una nuova: un id suo e il primo colore che nessuna usa. Si rifà a ogni apertura.
  // biome-ignore lint/correctness/useExhaustiveDependencies: si rifà a ogni apertura
  const initial = useMemo<ProductCategory>(() => {
    if (category) return category;
    const used = new Set(categories.list.map((c) => c.color));
    const color = CATEGORY_COLORS.find((c) => !used.has(c)) ?? 'grigio';
    return { id: randomId(), name: '', icon: 'tag', color };
  }, [category, open]);

  return (
    <CategoryEditorDialog
      title={category ? 'Modifica categoria' : 'Nuova categoria'}
      titleClassName="vl-display text-2xl font-bold"
      initial={initial}
      open={open}
      onOpenChange={onOpenChange}
      finalFocus={finalFocus}
      nameError={(name) => {
        if (name.trim() === '') return 'Scrivi un nome.';
        const taken = categories.list.some(
          (o) => o.id !== initial.id && sameCategoryName(o.name, name),
        );
        return taken ? NAME_TAKEN : null;
      }}
      onSave={(look) => {
        const saved = { ...initial, ...look };
        changeCategories((c) => upsertCategory(c, saved));
        onSaved?.(saved);
      }}
    />
  );
}
