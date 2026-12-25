// I prodotti di un preset nel suo riquadro: un `Item` per prodotto (categoria, nome, fino
// a che prezzo e cosa cerca, in parole) con Modifica e la × (al suo posto, «Rimettilo»), in due
// colonne dal tablet, i primi 10 e gli altri a richiesta, e «Aggiungi un prodotto».
// Aggiungere e modificare si fanno nella finestra del prodotto.

import {
  categoryOf,
  describeRule,
  type Preset,
  type ProductQuery,
  parseRule,
  sameRuleName,
} from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from '@rc/ui/components/item';
import { Pencil, Plus, X } from 'lucide-react';
import { useRef, useState } from 'react';

import { CategoryBadge } from '../components/CategoryBadge.tsx';
import { ProductDialog } from '../components/ProductDialog.tsx';
import { euro } from '../lib/price.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { Removed } from './Removed.tsx';
import { firstOnes, ITEM_GRID, SHOWN, ShowAll } from './ShowAll.tsx';

function ProductRow({
  rule,
  onEdit,
  onRemove,
  editRef,
  removeRef,
}: {
  rule: ProductQuery;
  onEdit: () => void;
  onRemove: () => void;
  editRef: (el: HTMLButtonElement | null) => void;
  removeRef: (el: HTMLButtonElement | null) => void;
}) {
  const category = categoryOf(useVolantini().categories, rule.name);
  const search = rule.expression?.trim() ?? '';
  // La ricerca in parole («trova pasta o spaghetti; esclude glutine»), se non è il nome.
  const refined = search !== '' && search !== rule.name.trim();
  return (
    <Item role="listitem" variant="outline" size="sm" className="bg-background">
      <ItemMedia>
        <CategoryBadge category={category} withName nameClassName="sr-only" />
      </ItemMedia>
      <ItemContent className="min-w-0">
        <ItemTitle className="line-clamp-2">{rule.name}</ItemTitle>
        {/* Il prezzo su una riga sua: in fondo a una ricerca lunga finirebbe tagliato. */}
        <ItemDescription>
          {rule.maxPrice === undefined ? 'qualsiasi prezzo' : `fino a ${euro(rule.maxPrice)}`}
        </ItemDescription>
        {refined && (
          <ItemDescription title={describeRule(parseRule(search))}>
            {describeRule(parseRule(search))}
          </ItemDescription>
        )}
      </ItemContent>
      <ItemActions className="gap-0">
        <Button
          ref={editRef}
          variant="ghost"
          size="sm"
          aria-label={`Modifica ${rule.name}`}
          onClick={onEdit}
        >
          <Pencil />
          <span className="hidden sm:inline">Modifica</span>
        </Button>
        <Button
          ref={removeRef}
          variant="ghost"
          size="icon-sm"
          aria-label={`Togli ${rule.name}`}
          onClick={onRemove}
        >
          <X />
        </Button>
      </ItemActions>
    </Item>
  );
}

export function ProductList({ preset, labelledBy }: { preset: Preset; labelledBy: string }) {
  const v = useVolantini();
  const [dialog, setDialog] = useState<{ open: boolean; rule: ProductQuery | null }>({
    open: false,
    rule: null,
  });
  const [all, setAll] = useState(false);
  // L'ultimo prodotto tolto e dov'era: con la sua ricerca e il prezzo, si rimette uguale.
  const [removed, setRemoved] = useState<{ rule: ProductQuery; at: number } | null>(null);
  const products = preset.products;
  const save = (next: ProductQuery[]) =>
    v.updatePreset(preset.id, { name: preset.name, retailers: preset.retailers, products: next });
  const remove = (at: number) => {
    const rule = products[at];
    if (!rule) return;
    setRemoved({ rule, at });
    save(products.filter((_, i) => i !== at));
  };
  // Il fuoco dopo un'azione: sulla × del prodotto rimesso, sul Modifica di quello salvato
  // (rinominato, la riga è nuova e il pulsante che ha aperto la finestra non c'è più).
  const focusRemove = useRef<string | null>(null);
  const saved = useRef<string | null>(null);
  const edits = useRef(new Map<string, HTMLButtonElement>());
  // Nel frattempo è tornato un prodotto con lo stesso nome (rimesso, dalla finestra o da
  // un'altra scheda): «Rimettilo» non c'è più.
  const gone =
    removed && !products.some((r) => sameRuleName(r.name, removed.rule.name)) ? removed : null;
  const restore = () => {
    if (!gone) return;
    setRemoved(null);
    focusRemove.current = gone.rule.name;
    save(products.toSpliced(Math.min(gone.at, products.length), 0, gone.rule));
  };
  const rows = products.map((r, i) => (
    <ProductRow
      key={r.name}
      rule={r}
      onEdit={() => setDialog({ open: true, rule: r })}
      onRemove={() => remove(i)}
      editRef={(el) => {
        if (el) edits.current.set(r.name, el);
        else edits.current.delete(r.name);
      }}
      removeRef={(el) => {
        if (el && focusRemove.current === r.name) {
          focusRemove.current = null;
          el.focus();
        }
      }}
    />
  ));
  if (gone)
    rows.splice(
      Math.min(gone.at, rows.length),
      0,
      <Removed key={`tolto:${gone.rule.name}`} name={gone.rule.name} onRestore={restore} />,
    );
  return (
    <div className="grid gap-2">
      {rows.length > 0 && (
        <ItemGroup aria-labelledby={labelledBy} className={ITEM_GRID}>
          {firstOnes(rows, all, gone?.at ?? null)}
        </ItemGroup>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => setDialog({ open: true, rule: null })}>
          <Plus /> Aggiungi un prodotto
        </Button>
        <ShowAll count={products.length} noun="prodotti" all={all} onToggle={() => setAll(!all)} />
      </div>
      <ProductDialog
        open={dialog.open}
        onOpenChange={(open) => setDialog({ ...dialog, open })}
        presetId={preset.id}
        rule={dialog.rule}
        finalFocus={() => {
          const name = saved.current;
          saved.current = null;
          return (name !== null && edits.current.get(name)) || true;
        }}
        onSaved={(rule) => {
          if (dialog.rule !== null) saved.current = rule.name;
          // Un prodotto nuovo va in fondo: oltre la decima riga, l'elenco si apre per mostrarlo.
          if (dialog.rule === null && products.length >= SHOWN) setAll(true);
          setRemoved(null);
        }}
      />
    </div>
  );
}
