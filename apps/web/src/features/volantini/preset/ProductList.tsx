// I prodotti di un preset nel suo riquadro: una riga per prodotto con Modifica e la ×
// (al posto della riga tolta, «Rimettilo»), le prime 10 e le altre a richiesta, e
// «Aggiungi un prodotto». Aggiungere e modificare si fanno nella finestra del prodotto.

import { categoryOf, type Preset, type ProductQuery, sameRuleName } from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import { Pencil, Plus, X } from 'lucide-react';
import { useRef, useState } from 'react';

import { CategoryBadge } from '../components/CategoryBadge.tsx';
import { ProductDialog } from '../components/ProductDialog.tsx';
import { euro } from '../lib/price.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { Removed } from './Removed.tsx';

/** Quante righe si vedono prima di «Mostra tutti». */
const SHOWN = 10;

/** «i 10», ma «gli 11», «gli 8», «gli 80». */
export function theNumber(n: number): string {
  const digits = String(n);
  const head = Number(digits.slice(0, ((digits.length - 1) % 3) + 1));
  return `${digits.startsWith('8') || head === 11 ? 'gli' : 'i'} ${n}`;
}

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
        <span className="text-muted-foreground text-xs">
          {rule.maxPrice === undefined ? 'qualsiasi prezzo' : `fino a ${euro(rule.maxPrice)}`}
        </span>
      </div>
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
      <Removed
        key={`tolto:${gone.rule.name}`}
        name={gone.rule.name}
        shape="row"
        onRestore={restore}
      />,
    );
  const shown = all ? rows : rows.slice(0, SHOWN + (gone && gone.at < SHOWN ? 1 : 0));
  return (
    <div className="grid gap-2">
      {rows.length > 0 && (
        <ul aria-labelledby={labelledBy} className="grid gap-2">
          {shown}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" size="sm" onClick={() => setDialog({ open: true, rule: null })}>
          <Plus /> Aggiungi un prodotto
        </Button>
        {products.length > SHOWN && (
          <Button variant="ghost" size="sm" onClick={() => setAll(!all)}>
            {all ? 'Mostra meno' : `Mostra tutti ${theNumber(products.length)} prodotti`}
          </Button>
        )}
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
