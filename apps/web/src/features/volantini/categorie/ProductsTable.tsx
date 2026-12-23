// La data table dei prodotti dei preset (TanStack Table 9 + Table di shadcn):
// spunte, ordinamento per prodotto o categoria, ricerca; sotto ogni prodotto i suoi
// preset e il menu per vedere quelli di un preset solo. Scorre nel suo
// riquadro con l'intestazione ferma; con qualcosa di spuntato, sotto, la barra
// che dà o toglie la stessa categoria a tutti gli scelti, ferma in fondo allo
// schermo. Dopo, un avviso (sopra la barra, non dentro) con Annulla per 4 secondi. Niente
// pagine: con le pagine non si vedrebbe cosa è spuntato nelle altre.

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
import { toast } from '@rc/ui/components/sonner';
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
import { Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { CategoryBadge } from '../components/CategoryBadge.tsx';
import { PresetMenu } from '../components/PresetMenu.tsx';
import { ariaSort, SortHeader } from '../components/SortHeader.tsx';
import {
  assignMany,
  filterProducts,
  productPresets,
  restoreAssignments,
  snapshotAssignments,
} from '../lib/categoryProducts.ts';
import { useVolantini } from '../lib/useVolantini.tsx';

type ProductRow = {
  key: string;
  name: string;
  category: ProductCategory | null;
  /** I suoi preset, «Discount, Spesa». */
  presets: string;
};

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

const UNDO_MS = 4000;

const productCount = (n: number) => `${n} prodott${n === 1 ? 'o' : 'i'}`;

// La Checkbox di shadcn disegna la spunta anche "a metà": qui una lineetta.
const MIXED =
  'data-indeterminate:border-primary data-indeterminate:bg-primary dark:data-indeterminate:bg-primary data-indeterminate:text-primary-foreground data-indeterminate:[&_svg]:hidden data-indeterminate:before:h-0.5 data-indeterminate:before:w-2 data-indeterminate:before:rounded-full data-indeterminate:before:bg-current';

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
    <>
      {/* Sotto la tabella, lo spazio della barra: in fondo alla pagina non copre i prodotti. */}
      <div aria-hidden className="h-24 min-[601px]:h-16 lg:hidden" />
      <section
        aria-label="Prodotti scelti"
        // Ferma in fondo allo schermo, al centro, anche in fondo alla pagina: nel flusso il
        // piè di pagina la spingerebbe in su, sotto l'avviso di Sonner (che sta più in alto
        // apposta). Sotto i 600 px (dove Sonner usa l'offset del telefono) in due righe:
        // numero e X, poi le azioni.
        className="bg-card/95 fixed inset-x-4 bottom-3 z-20 mx-auto flex max-w-2xl flex-wrap items-center gap-x-3 gap-y-2 rounded-xl border px-3 py-2 shadow-lg backdrop-blur"
      >
        <span className="text-sm font-semibold tabular-nums">
          {count} scelt{count === 1 ? 'o' : 'i'}
        </span>
        <span className="flex-1" />
        <ButtonGroup className="max-[600px]:order-last max-[600px]:w-full">
          <Select
            items={list.map((c) => ({ value: c.id, label: c.name }))}
            value={null}
            onValueChange={(v) => {
              if (typeof v === 'string') onAssign(v);
            }}
            disabled={list.length === 0}
          >
            <SelectTrigger aria-label="Assegna a" size="sm" className="min-w-32 max-[600px]:flex-1">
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
        </ButtonGroup>
        <Button variant="ghost" size="sm" onClick={onCancel}>
          <X aria-hidden />
          <span className="max-sm:sr-only">Annulla la scelta</span>
        </Button>
      </section>
    </>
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
  const { categories, changeCategories, presets } = useVolantini();
  const [text, setText] = useState('');
  // Il filtro per preset non si ricorda; un preset che sparisce vale Tutti.
  const [presetId, setPresetId] = useState<string | null>(null);
  const preset = presets.find((p) => p.id === presetId) ?? null;
  const presetsOf = useMemo(() => productPresets(presets), [presets]);
  const [sorting, setSorting] = useState<SortingState>([{ id: 'prodotto', desc: false }]);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  // Un avviso alla volta: l'ultima azione è quella che si annulla. Un id nuovo a
  // ogni azione, perché con lo stesso id Sonner terrebbe il tempo del precedente.
  const undoToast = useRef<string | number | null>(null);
  // Quando la barra se ne va il cursore va sulla ricerca invece di perdersi sul
  // body. Dopo Annulla nell'avviso ce lo rimette Sonner (torna dov'era).
  const searchRef = useRef<HTMLInputElement>(null);
  const refocus = useRef(false);
  const closeUndo = () => {
    if (undoToast.current !== null) toast.dismiss(undoToast.current);
    undoToast.current = null;
  };
  // Uscendo dalla pagina l'avviso se ne va: Annulla non avrebbe più dove agire.
  // biome-ignore lint/correctness/useExhaustiveDependencies: solo allo smontaggio, closeUndo legge un ref
  useEffect(() => closeUndo, []);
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
    () => filterProducts(products, categories, { text, category: filter, preset }),
    [products, categories, text, filter, preset],
  );
  const data = useMemo(
    () =>
      visible.map((name) => ({
        key: productKey(name),
        name,
        category: categoryOf(categories, name) ?? null,
        presets: (presetsOf.get(productKey(name)) ?? []).map((p) => p.name).join(', '),
      })),
    [visible, categories, presetsOf],
  );
  const table = useTable({
    features,
    columns,
    data,
    getRowId: (r) => r.key,
    enableSortingRemoval: false,
    state: { sorting, rowSelection },
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
  });
  const rows = table.getRowModel().rows;
  const hasChosen = Object.keys(rowSelection).length > 0;
  useEffect(() => {
    if (refocus.current && !hasChosen) {
      refocus.current = false;
      searchRef.current?.focus();
    }
  }, [hasChosen]);
  // Solo i prodotti ancora nei preset: uno sparito nel frattempo non riceve nulla.
  const chosen = products.filter((n) => rowSelection[productKey(n)]);
  const allVisible = rows.length > 0 && rows.every((r) => r.getIsSelected());
  const someVisible = rows.some((r) => r.getIsSelected());
  const sortOf = (id: string) => table.getColumn(id)?.getIsSorted() ?? false;
  const sortBy = (id: string) => () => table.getColumn(id)?.toggleSorting();

  const apply = (id: string | null) => {
    const names = chosen;
    const before = snapshotAssignments(categories, names);
    changeCategories((c) => assignMany(c, names, id));
    const name = categories.list.find((c) => c.id === id)?.name;
    const n = names.length;
    refocus.current = true;
    setRowSelection({});
    closeUndo();
    undoToast.current = toast(
      name
        ? `${productCount(n)} spostat${n === 1 ? 'o' : 'i'} in ${name}`
        : `Categoria tolta a ${productCount(n)}`,
      {
        duration: UNDO_MS,
        action: {
          label: 'Annulla',
          // Tornano le categorie di prima e, se nel frattempo non si è spuntato
          // altro, la stessa scelta, per sceglierne un'altra.
          onClick: () => {
            changeCategories((c) => restoreAssignments(c, before));
            setRowSelection((now) =>
              Object.keys(now).length > 0
                ? now
                : Object.fromEntries(names.map((x) => [productKey(x), true])),
            );
          },
        },
      },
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
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b p-2">
          {/* Sul telefono la ricerca sopra, il menu dei preset e il numero sotto. */}
          <InputGroup className="min-w-40 flex-1 max-sm:basis-full">
            <InputGroupInput
              ref={searchRef}
              aria-label="Cerca un prodotto"
              placeholder="Cerca un prodotto"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <InputGroupAddon>
              <Search />
            </InputGroupAddon>
          </InputGroup>
          <PresetMenu presets={presets} preset={presetId} onPreset={setPresetId} />
          <span className="text-muted-foreground ml-auto shrink-0 text-sm tabular-nums">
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
                      <TableCell className="truncate font-medium">
                        {r.name}
                        {r.presets && (
                          <span className="text-muted-foreground block truncate text-xs font-normal">
                            {r.presets}
                          </span>
                        )}
                      </TableCell>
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
      {chosen.length > 0 && (
        <SelectionBar
          count={chosen.length}
          onAssign={apply}
          onClear={() => apply(null)}
          onCancel={() => {
            refocus.current = true;
            setRowSelection({});
          }}
        />
      )}
    </div>
  );
}
