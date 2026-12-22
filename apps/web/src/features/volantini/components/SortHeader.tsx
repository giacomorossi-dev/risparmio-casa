// Un'intestazione di colonna che ordina: il nome e la freccia della direzione.
// La usano la tabella dei prodotti delle Categorie e quella dei Volantini.

import { Button } from '@rc/ui/components/button';
import { cn } from '@rc/ui/lib/utils';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';

export type SortDirection = false | 'asc' | 'desc';

export function SortHeader({
  label,
  sorted,
  onSort,
  labelClassName,
}: {
  label: string;
  sorted: SortDirection;
  onSort: () => void;
  labelClassName?: string;
}) {
  const Icon = sorted === 'asc' ? ArrowUp : sorted === 'desc' ? ArrowDown : ArrowUpDown;
  return (
    <Button variant="ghost" size="sm" className="-ml-2 h-8 px-2" onClick={onSort}>
      <span className={labelClassName}>{label}</span>
      <Icon aria-hidden className={cn(!sorted && 'text-muted-foreground/60')} />
    </Button>
  );
}

/** Il valore di `aria-sort` della colonna. */
export const ariaSort = (s: SortDirection) =>
  s === 'asc' ? 'ascending' : s === 'desc' ? 'descending' : undefined;
