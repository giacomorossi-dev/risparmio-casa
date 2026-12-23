// I prodotti di un preset nel suo riquadro: una riga per prodotto con Modifica e la ×
// (che si annulla con «Rimettilo»), le prime 10 e le altre a richiesta, e «Aggiungi un
// prodotto». Aggiungere e modificare si fanno nella finestra del prodotto.

import { categoryOf, type Preset, type ProductQuery, sameRuleName } from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import { Pencil, Plus, X } from 'lucide-react';
import { useState } from 'react';

import { CategoryBadge } from '../components/CategoryBadge.tsx';
import { ProductDialog } from '../components/ProductDialog.tsx';
import { euro } from '../lib/price.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { UndoNote } from './UndoNote.tsx';

/** Quante righe si vedono prima di «Mostra tutti». */
const SHOWN = 10;

function ProductRow({
  rule,
  onEdit,
  onRemove,
}: {
  rule: ProductQuery;
  onEdit: () => void;
  onRemove: () => void;
}) {
  const category = categoryOf(useVolantini().categories, rule.name);
  const refined = rule.expression !== undefined && rule.expression.trim() !== '';
  return (
    <li className="bg-background flex items-center gap-2 rounded-lg border py-1 pr-1 pl-3">
      {/* Alta come il segno della categoria: righe con e senza categoria alte uguali. */}
      <div className="flex min-h-8 min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 py-1 text-sm">
        {category && <CategoryBadge category={category} withName nameClassName="sr-only" />}
        <span className="font-medium">{rule.name}</span>
        {refined && (
          <span className="text-muted-foreground text-xs">cerca «{rule.expression}»</span>
        )}
        {rule.maxPrice !== undefined && (
          <span className="text-muted-foreground text-xs">fino a {euro(rule.maxPrice)}</span>
        )}
      </div>
      <Button variant="ghost" size="sm" aria-label={`Modifica ${rule.name}`} onClick={onEdit}>
        <Pencil />
        <span className="hidden sm:inline">Modifica</span>
      </Button>
      <Button variant="ghost" size="icon-sm" aria-label={`Togli ${rule.name}`} onClick={onRemove}>
        <X />
      </Button>
    </li>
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
  const restore = () => {
    if (!removed) return;
    setRemoved(null);
    // Nel frattempo è tornato un prodotto con lo stesso nome: resta quello.
    if (products.some((r) => sameRuleName(r.name, removed.rule.name))) return;
    save(products.toSpliced(Math.min(removed.at, products.length), 0, removed.rule));
  };
  const shown = all ? products : products.slice(0, SHOWN);
  return (
    <div className="grid gap-2">
      {products.length > 0 && (
        <ul aria-labelledby={labelledBy} className="grid gap-2">
          {shown.map((r, i) => (
            <ProductRow
              key={r.name}
              rule={r}
              onEdit={() => setDialog({ open: true, rule: r })}
              onRemove={() => remove(i)}
            />
          ))}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => setDialog({ open: true, rule: null })}>
          <Plus /> Aggiungi un prodotto
        </Button>
        {products.length > SHOWN && (
          <Button variant="ghost" size="sm" onClick={() => setAll(!all)}>
            {all ? 'Mostra meno' : `Mostra tutti i ${products.length} prodotti`}
          </Button>
        )}
      </div>
      <UndoNote text={removed && `Tolto «${removed.rule.name}».`} onRestore={restore} />
      <ProductDialog
        open={dialog.open}
        onOpenChange={(open) => setDialog({ ...dialog, open })}
        presetId={preset.id}
        rule={dialog.rule}
        onSaved={() => {
          // Un prodotto nuovo va in fondo: oltre la decima riga, l'elenco si apre per mostrarlo.
          if (dialog.rule === null && products.length >= SHOWN) setAll(true);
          setRemoved(null);
        }}
      />
    </div>
  );
}
