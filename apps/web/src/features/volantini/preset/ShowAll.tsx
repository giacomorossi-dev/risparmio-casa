// Negozi e prodotti di un preset possono essere tanti: si vedono i primi 10, gli altri con
// «Mostra tutti gli N …». Un elenco di `Item` in due colonne dal tablet in su.

import { Button } from '@rc/ui/components/button';

/** Quante voci si vedono prima di «Mostra tutti». */
export const SHOWN = 10;

/** L'elenco di `Item` di negozi e prodotti: una colonna sul telefono, due dal tablet. */
export const ITEM_GRID = 'grid gap-2 has-data-[size=sm]:gap-2 md:grid-cols-2';

/** «i 10», ma «gli 11», «gli 8», «gli 80». */
export function theNumber(n: number): string {
  const digits = String(n);
  const head = Number(digits.slice(0, ((digits.length - 1) % 3) + 1));
  return `${digits.startsWith('8') || head === 11 ? 'gli' : 'i'} ${n}`;
}

/**
 * Le voci che si vedono: tutte, o le prime 10. «Tolto «X». Rimettilo» (al posto `at`) non
 * conta: non spinge fuori la decima voce.
 */
export function firstOnes<T>(items: T[], all: boolean, removedAt: number | null): T[] {
  if (all) return items;
  return items.slice(0, SHOWN + (removedAt !== null && removedAt < SHOWN ? 1 : 0));
}

export function ShowAll({
  count,
  noun,
  all,
  onToggle,
}: {
  count: number;
  noun: string;
  all: boolean;
  onToggle: () => void;
}) {
  if (count <= SHOWN) return null;
  return (
    <Button variant="ghost" size="sm" onClick={onToggle}>
      {all ? 'Mostra meno' : `Mostra tutti ${theNumber(count)} ${noun}`}
    </Button>
  );
}
