// Il segno di una categoria: la sua icona in un cerchio del suo colore, e il
// nome dove c'è posto. Senza categoria: un'etichetta grigia.

import type { ProductCategory } from '@rc/dc/model';
import { cn } from '@rc/ui/lib/utils';

import { CATEGORY_ICON } from '../../../components/category/categoryIcons.ts';
import { categoryStyle } from '../../../components/category/categoryStyle.ts';

export const NO_CATEGORY = 'Senza categoria';

export function CategoryBadge({
  category,
  withName = false,
  className,
  nameClassName,
}: {
  category: ProductCategory | null;
  withName?: boolean;
  className?: string;
  /** Per il nome, es. `sr-only` dove c'è posto solo per il segno. */
  nameClassName?: string;
}) {
  const { Icon } = CATEGORY_ICON[category?.icon ?? 'tag'];
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-2', className)}>
      <span
        aria-hidden
        className="inline-grid size-6 shrink-0 place-items-center rounded-full"
        style={categoryStyle(category?.color ?? 'grigio')}
      >
        <Icon className="size-3.5" />
      </span>
      {withName && (
        <span className={cn('truncate', nameClassName)}>{category?.name ?? NO_CATEGORY}</span>
      )}
    </span>
  );
}
