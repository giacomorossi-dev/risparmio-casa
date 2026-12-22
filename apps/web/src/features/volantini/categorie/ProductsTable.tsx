// La data table dei prodotti dei preset (TanStack Table 9 + Table di shadcn):
// spunte, ordinamento per prodotto o categoria, ricerca. Scorre nel suo
// riquadro con l'intestazione ferma; sotto, la barra che dà o toglie la stessa
// categoria a tutti gli scelti, ferma in fondo allo schermo finché si vede la
// tabella. Niente pagine: con le pagine non si vedrebbe cosa è spuntato nelle altre.

import { categoryOf, type ProductCategory, productKey, sortedCategories } from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import { ButtonGroup } from '@rc/ui/components/button-group';
import { Checkbox } from '@rc/ui/components/checkbox';
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@rc/ui/components/empty';
import { InputGroup, InputGroupAddon, InputGroupInput } from '@rc/ui/components/input-group';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@rc/ui/components/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@rc/ui/components/table';
import { cn } from '@rc/ui/lib/utils';
import { Link } from '@tanstack/react-router';
import {
  createColumnHelper,
  createSortedRowModel,
  type RowSelectionState,
  rowSelectionFeature,
  rowSortingFeature,
  type SortingState,
  tableFeatures,
  useTable,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, Search, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';

import { CategoryBadge } from '../components/CategoryBadge.tsx';
import { assignMany, filterProducts } from '../lib/categoryProducts.ts';
import { useVolantini } from '../lib/useVolantini.tsx';

type ProductRow = { key: string; name: string; category: ProductCategory | null };

const features = tableFeatures({
  rowSelectionFeature,
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
});
const column = createColumnHelper<typeof features, ProductRow>();
const byName = (a: string, b: string) => a.localeCompare(b, 'it');
const columns = column.columns([
  column.accessor('name', {
    id: 'prodotto',
    sortFn: (a, b) => byName(a.original.name, b.original.name),
  }),
  column.accessor((r) => r.category?.name, {
    id: 'categoria',
    // Senza categoria in fondo, in tutti e due i versi.
    sortUndefined: 'last',
    // Il primo tocco ordina dalla A: TanStack sceglierebbe dalle prime righe, e
    // se lì non c'è nessuna categoria partirebbe dalla Z.
    sortDescFirst: false,
    sortFn: (a, b, id) => byName(String(a.getValue(id)), String(b.getValue(id))),
  }),
]);

const MESSAGE_MS = 5000;

const productCount = (n: number) => `${n} prodott${n === 1 ? 'o' : 'i'}`;

function SortHeader({
  label,
  sorted,
  onSort,
  labelClassName,
}: {
  label: string;
  sorted: false | 'asc' | 'desc';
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

// La Checkbox di shadcn disegna la spunta anche "a metà": qui una lineetta.
const MIXED =
  'data-indeterminate:border-primary data-indeterminate:bg-primary dark:data-indeterminate:bg-primary data-indeterminate:text-primary-foreground data-indeterminate:[&_svg]:hidden data-indeterminate:before:h-0.5 data-indeterminate:before:w-2 data-indeterminate:before:rounded-full data-indeterminate:before:bg-current';

const ariaSort = (s: false | 'asc' | 'desc') =>
  s === 'asc' ? 'ascending' : s === 'desc' ? 'descending' : undefined;

function SelectionBar({
  count,
  message,
  onAssign,
  onClear,
  onCancel,
  floating,
}: {
  count: number;
  message: string;
  onAssign: (id: string) => void;
  onClear: () => void;
  onCancel: () => void;
  /** Ferma in fondo allo schermo: c'è qualcosa di scelto o un messaggio da leggere. */
  floating: boolean;
}) {
  const { categories } = useVolantini();
  const list = sortedCategories(categories.list);
  const off = count === 0;
  return (
    <section
      aria-label="Prodotti scelti"
      // La tabella può finire sotto lo schermo: mentre serve la barra resta in vista.
      // Non sempre, perché coprirebbe le prime righe sul telefono.
      className={cn(
        'bg-card/95 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-3 py-2 backdrop-blur',
        floating && 'sticky bottom-3 z-20 shadow-lg',
      )}
    >
      <span className={cn('text-sm font-semibold tabular-nums', off && 'text-muted-foreground')}>
        {off ? 'Nessun prodotto scelto' : `${count} scelt${count === 1 ? 'o' : 'i'}`}
      </span>
      <p aria-live="polite" className="text-sm empty:hidden">
        {message}
      </p>
      <span className="flex-1" />
      <ButtonGroup>
        <Select
          items={list.map((c) => ({ value: c.id, label: c.name }))}
          value={null}
          onValueChange={(v) => {
            if (typeof v === 'string') onAssign(v);
          }}
          disabled={off || list.length === 0}
        >
          <SelectTrigger aria-label="Assegna a" size="sm" className="min-w-32">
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
        <Button variant="outline" size="sm" disabled={off} onClick={onClear}>
          Togli la categoria
        </Button>
      </ButtonGroup>
      <Button variant="ghost" size="sm" disabled={off} onClick={onCancel}>
        <X aria-hidden />
        <span className="max-sm:sr-only">Annulla la scelta</span>
      </Button>
    </section>
  );
}

export function ProductsTable({
  products,
  filter,
  className,
}: {
  products: readonly string[];
  filter: string;
  className?: string;
}) {
  const { categories, changeCategories } = useVolantini();
  const [text, setText] = useState('');
  const [sorting, setSorting] = useState<SortingState>([{ id: 'prodotto', desc: false }]);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [message, setMessage] = useState('');
  // Il messaggio dell'azione resta qualche secondo, poi la barra torna al suo posto.
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(''), MESSAGE_MS);
    return () => clearTimeout(t);
  }, [message]);
  // Un prodotto sparito dai preset perde la spunta: se torna, torna senza.
  useEffect(() => {
    const present = new Set(products.map(productKey));
    setRowSelection((prev) => {
      const kept = Object.keys(prev).filter((k) => present.has(k));
      return kept.length === Object.keys(prev).length
        ? prev
        : Object.fromEntries(kept.map((k) => [k, true]));
    });
  }, [products]);

  const visible = useMemo(
    () => filterProducts(products, categories, { text, category: filter }),
    [products, categories, text, filter],
  );
  const data = useMemo(
    () =>
      visible.map((name) => ({
        key: productKey(name),
        name,
        category: categoryOf(categories, name) ?? null,
      })),
    [visible, categories],
  );
  const table = useTable({
    features,
    columns,
    data,
    getRowId: (r) => r.key,
    enableSortingRemoval: false,
    state: { sorting, rowSelection },
    onSortingChange: setSorting,
    onRowSelectionChange: (u) => {
      setMessage('');
      setRowSelection(u);
    },
  });
  const rows = table.getRowModel().rows;
  // Solo i prodotti ancora nei preset: uno sparito nel frattempo non riceve nulla.
  const chosen = products.filter((n) => rowSelection[productKey(n)]);
  const allVisible = rows.length > 0 && rows.every((r) => r.getIsSelected());
  const someVisible = rows.some((r) => r.getIsSelected());
  const sortOf = (id: string) => table.getColumn(id)?.getIsSorted() ?? false;
  const sortBy = (id: string) => () => table.getColumn(id)?.toggleSorting();

  const apply = (id: string | null) => {
    changeCategories((c) => assignMany(c, chosen, id));
    const name = categories.list.find((c) => c.id === id)?.name;
    setRowSelection({});
    setMessage(
      name
        ? `${productCount(chosen.length)} in ${name}`
        : `Categoria tolta a ${productCount(chosen.length)}`,
    );
  };

  if (products.length === 0) {
    return (
      <Empty className={cn('rounded-xl border', className)}>
        <EmptyHeader>
          <EmptyTitle>Ancora nessun prodotto</EmptyTitle>
          <EmptyDescription>
            Nessun prodotto nei preset: aggiungili dalle{' '}
            <Link to="/volantini" className="underline underline-offset-4">
              Offerte
            </Link>
            .
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    );
  }

  return (
    <div className={cn('flex min-h-0 flex-col gap-2', className)}>
      <div className="bg-card flex h-[65dvh] min-h-0 flex-col overflow-hidden rounded-xl border lg:h-auto lg:flex-1">
        <div className="flex items-center gap-3 border-b p-2">
          <InputGroup className="min-w-0 flex-1">
            <InputGroupInput
              aria-label="Cerca un prodotto"
              placeholder="Cerca un prodotto"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
          </InputGroup>
          <span className="text-muted-foreground shrink-0 text-sm tabular-nums">
            {productCount(visible.length)}
          </span>
        </div>
        {/* Il contenitore della Table di shadcn diventa il riquadro che scorre: lì il thead resta fermo. */}
        <div className="min-h-0 flex-1 *:data-[slot=table-container]:h-full *:data-[slot=table-container]:overflow-auto">
          <Table aria-label="Prodotti" className="table-fixed">
            <TableHeader className="bg-card sticky top-0 z-10 shadow-[0_1px_0_var(--border)]">
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-10">
                  <Checkbox
                    aria-label="Scegli tutti i prodotti visibili"
                    className={MIXED}
                    checked={allVisible}
                    indeterminate={someVisible && !allVisible}
                    disabled={rows.length === 0}
                    onCheckedChange={() => table.toggleAllRowsSelected(!allVisible)}
                  />
                </TableHead>
                <TableHead aria-sort={ariaSort(sortOf('prodotto'))}>
                  <SortHeader
                    label="Prodotto"
                    sorted={sortOf('prodotto')}
                    onSort={sortBy('prodotto')}
                  />
                </TableHead>
                <TableHead
                  aria-sort={ariaSort(sortOf('categoria'))}
                  className="w-14 sm:w-48 lg:w-56"
                >
                  <SortHeader
                    label="Categoria"
                    labelClassName="max-sm:sr-only"
                    sorted={sortOf('categoria')}
                    onSort={sortBy('categoria')}
                  />
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={3} className="text-muted-foreground py-8 text-center">
                    Nessun prodotto con questi filtri.
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => {
                  const r = row.original;
                  const selected = row.getIsSelected();
                  return (
                    <TableRow
                      key={row.id}
                      data-state={selected ? 'selected' : undefined}
                      className="cursor-pointer"
                      onClick={() => row.toggleSelected()}
                    >
                      <TableCell>
                        <Checkbox
                          aria-label={`Scegli ${r.name}`}
                          checked={selected}
                          onCheckedChange={(v) => row.toggleSelected(v)}
                          // Il clic sulla casella non risale alla riga: cambierebbe due volte.
                          onClick={(e) => e.stopPropagation()}
                        />
                      </TableCell>
                      <TableCell className="truncate font-medium">{r.name}</TableCell>
                      <TableCell>
                        {r.category ? (
                          <CategoryBadge
                            category={r.category}
                            withName
                            className="text-muted-foreground max-w-full"
                            nameClassName="max-sm:sr-only"
                          />
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>
      <SelectionBar
        floating={chosen.length > 0 || message !== ''}
        count={chosen.length}
        message={message}
        onAssign={apply}
        onClear={() => apply(null)}
        onCancel={() => setRowSelection({})}
      />
    </div>
  );
}
