// Il menu della categoria di un prodotto: "Nessuna" e le categorie, in ordine.

import { sortedCategories } from '@rc/dc/model';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@rc/ui/components/select';

import { useVolantini } from '../lib/useVolantini.tsx';
import { CategoryBadge } from './CategoryBadge.tsx';

/** Il valore di "nessuna categoria" nel menu: un id vero non è mai vuoto. */
const NONE = '';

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
