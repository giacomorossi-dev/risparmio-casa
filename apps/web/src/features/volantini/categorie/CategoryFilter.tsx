// Il filtro di categoria come menu: sul telefono sta al posto del pannello.

import { sortedCategories } from '@rc/dc/model';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@rc/ui/components/select';

import { CategoryBadge } from '../components/CategoryBadge.tsx';
import { ALL_PRODUCTS, shownFilter, WITHOUT_CATEGORY } from '../lib/categoryProducts.ts';
import { useVolantini } from '../lib/useVolantini.tsx';

export function CategoryFilter({
  value,
  onChange,
}: {
  value: string;
  onChange: (filter: string) => void;
}) {
  const { categories } = useVolantini();
  const list = sortedCategories(categories.list);
  return (
    <Select
      items={[
        { value: ALL_PRODUCTS, label: 'Tutti' },
        { value: WITHOUT_CATEGORY, label: 'Senza categoria' },
        ...list.map((c) => ({ value: c.id, label: c.name })),
      ]}
      value={shownFilter(value, categories)}
      onValueChange={(v) => onChange(typeof v === 'string' ? v : ALL_PRODUCTS)}
    >
      <SelectTrigger aria-label="Categoria" className="w-auto min-w-0 flex-1">
        <SelectValue className="block min-w-0 truncate" />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={ALL_PRODUCTS}>Tutti</SelectItem>
        <SelectItem value={WITHOUT_CATEGORY}>Senza categoria</SelectItem>
        {list.map((c) => (
          <SelectItem key={c.id} value={c.id}>
            <CategoryBadge category={c} withName />
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
