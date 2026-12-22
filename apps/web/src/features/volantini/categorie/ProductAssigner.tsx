// I prodotti dei preset con le spunte: ricerca, filtro per categoria e una barra
// ferma in basso per dare (o togliere) la stessa categoria a tutti gli scelti.

import { categoryOf, type ProductCategories, productKey, sortedCategories } from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import { Checkbox } from '@rc/ui/components/checkbox';
import { Input } from '@rc/ui/components/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@rc/ui/components/select';
import { Link } from '@tanstack/react-router';
import { Search } from 'lucide-react';
import { useEffect, useState } from 'react';

import { CategoryBadge } from '../components/CategoryBadge.tsx';
import { assignMany, filterProducts } from '../lib/categoryProducts.ts';
import { useVolantini } from '../lib/useVolantini.tsx';

const ALL = 'tutte';
const NONE = 'nessuna';
const productCount = (n: number) => `${n} prodott${n === 1 ? 'o' : 'i'}`;

function ProductRow({
  name,
  categories,
  checked,
  onToggle,
}: {
  name: string;
  categories: ProductCategories;
  checked: boolean;
  onToggle: () => void;
}) {
  const category = categoryOf(categories, name);
  return (
    <li>
      {/* biome-ignore lint/a11y/noLabelWithoutControl: il controllo è il Checkbox di Base UI qui dentro. */}
      <label className="bg-card has-data-checked:border-primary/50 has-data-checked:bg-primary/5 flex min-h-11 cursor-pointer items-center gap-3 rounded-lg border px-3 py-2">
        <Checkbox checked={checked} onCheckedChange={onToggle} aria-label={`Scegli ${name}`} />
        <span className="min-w-0 flex-1 truncate font-medium">{name}</span>
        {category ? (
          <CategoryBadge
            category={category}
            withName
            className="text-muted-foreground max-w-[45%] text-sm"
          />
        ) : (
          <span className="text-muted-foreground text-sm">—</span>
        )}
      </label>
    </li>
  );
}

function SelectionBar({
  count,
  onAssign,
  onClear,
  onCancel,
}: {
  count: number;
  onAssign: (id: string) => void;
  onClear: () => void;
  onCancel: () => void;
}) {
  const { categories } = useVolantini();
  const list = sortedCategories(categories.list);
  return (
    <section
      aria-label="Prodotti scelti"
      className="bg-card sticky bottom-3 z-10 flex flex-wrap items-center gap-2 rounded-xl border p-2 pl-4 shadow-lg"
    >
      <span className="font-semibold tabular-nums">
        {count} scelt{count === 1 ? 'o' : 'i'}
      </span>
      <span className="flex-1" />
      <Select
        items={list.map((c) => ({ value: c.id, label: c.name }))}
        value={null}
        onValueChange={(v) => {
          if (typeof v === 'string') onAssign(v);
        }}
      >
        <SelectTrigger aria-label="Assegna a" size="sm" className="min-w-36">
          <SelectValue placeholder="Assegna a…" />
        </SelectTrigger>
        <SelectContent>
          {list.map((c) => (
            <SelectItem key={c.id} value={c.id}>
              <CategoryBadge category={c} withName />
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button variant="outline" size="sm" onClick={onClear}>
        Togli la categoria
      </Button>
      <Button variant="ghost" size="sm" onClick={onCancel}>
        Annulla la scelta
      </Button>
    </section>
  );
}

export function ProductAssigner({ products }: { products: readonly string[] }) {
  const { categories, changeCategories } = useVolantini();
  const [text, setText] = useState('');
  const [category, setCategory] = useState(ALL);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  // Un prodotto sparito dai preset perde la spunta: se torna, torna senza.
  useEffect(() => {
    const present = new Set(products.map(productKey));
    setSelected((prev) => {
      const next = new Set([...prev].filter((k) => present.has(k)));
      return next.size === prev.size ? prev : next;
    });
  }, [products]);
  const [done, setDone] = useState('');
  const list = sortedCategories(categories.list);
  // Un filtro su una categoria che non c'è più vale "Tutte".
  const shown = category === NONE || list.some((c) => c.id === category) ? category : ALL;
  const visible = filterProducts(products, categories, { text, category: shown });
  // Solo i prodotti ancora nei preset: uno sparito nel frattempo non riceve nulla.
  const chosen = products.filter((n) => selected.has(productKey(n)));

  const choose = (keys: string[], on: boolean) => {
    setDone('');
    setSelected((prev) => {
      const next = new Set(prev);
      for (const k of keys) {
        if (on) next.add(k);
        else next.delete(k);
      }
      return next;
    });
  };
  const apply = (id: string | null) => {
    changeCategories((c) => assignMany(c, chosen, id));
    const name = list.find((c) => c.id === id)?.name;
    setDone(
      name
        ? `${productCount(chosen.length)} in ${name}`
        : `Categoria tolta a ${productCount(chosen.length)}`,
    );
    setSelected(new Set());
  };

  if (products.length === 0) {
    return (
      <p className="text-muted-foreground">
        Nessun prodotto nei preset: aggiungili dalle{' '}
        <Link to="/volantini" className="text-foreground underline underline-offset-4">
          Offerte
        </Link>
        .
      </p>
    );
  }
  const visibleKeys = visible.map(productKey);
  const allVisibleChosen = visibleKeys.every((k) => selected.has(k));

  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <Search
            aria-hidden
            className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
          />
          <Input
            aria-label="Cerca un prodotto"
            placeholder="Cerca un prodotto"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="pl-9"
          />
        </div>
        <Select
          items={[
            { value: ALL, label: 'Tutte' },
            { value: NONE, label: 'Senza categoria' },
            ...list.map((c) => ({ value: c.id, label: c.name })),
          ]}
          value={shown}
          onValueChange={(v) => setCategory(typeof v === 'string' ? v : ALL)}
        >
          <SelectTrigger aria-label="Mostra" className="max-w-full min-w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Tutte</SelectItem>
            <SelectItem value={NONE}>Senza categoria</SelectItem>
            {list.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                <CategoryBadge category={c} withName />
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          variant="outline"
          disabled={visible.length === 0 || allVisibleChosen}
          onClick={() => choose(visibleKeys, true)}
        >
          Seleziona tutti
        </Button>
      </div>
      <p aria-live="polite" className="text-sm font-medium empty:hidden">
        {done}
      </p>
      {visible.length === 0 ? (
        <p className="text-muted-foreground">Nessun prodotto con questi filtri.</p>
      ) : (
        <ul aria-label="Prodotti" className="grid grid-cols-1 gap-1.5 md:grid-cols-2">
          {visible.map((name) => {
            const key = productKey(name);
            return (
              <ProductRow
                key={key}
                name={name}
                categories={categories}
                checked={selected.has(key)}
                onToggle={() => choose([key], !selected.has(key))}
              />
            );
          })}
        </ul>
      )}
      {chosen.length > 0 && (
        <SelectionBar
          count={chosen.length}
          onAssign={apply}
          onClear={() => apply(null)}
          onCancel={() => setSelected(new Set())}
        />
      )}
    </div>
  );
}
