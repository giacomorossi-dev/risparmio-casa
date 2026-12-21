// I prodotti cercati: una pastiglia per regola (toccandola si rifinisce, la ×
// la toglie, e si può rimettere) e un campo per aggiungerne scrivendo il nome.

import { categoryOf, type ProductQuery, sameRuleName } from '@rc/dc/model';
import { Input } from '@rc/ui/components/input';
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@rc/ui/components/popover';
import { cn } from '@rc/ui/lib/utils';
import { X } from 'lucide-react';
import { useId, useState } from 'react';

import { CategoriesDialog } from '../components/CategoriesDialog.tsx';
import { CategoryBadge } from '../components/CategoryBadge.tsx';
import { euro } from '../lib/price.ts';
import { useVolantini } from '../lib/useVolantini.tsx';
import { NAME_TAKEN, RuleEditor } from './RuleEditor.tsx';

const FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-ring';

function RuleChip({
  rule,
  others,
  onChange,
  onRemove,
  onManageCategories,
  previewable,
}: {
  rule: ProductQuery;
  others: readonly ProductQuery[];
  onChange: (next: ProductQuery) => void;
  onRemove: () => void;
  onManageCategories: () => void;
  previewable: boolean;
}) {
  const [open, setOpen] = useState(false);
  const category = categoryOf(useVolantini().categories, rule.name);
  const refined = rule.expression !== undefined && rule.expression.trim() !== '';
  return (
    <li className="bg-background inline-flex items-center rounded-full border text-sm">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          aria-label={`Rifinisci ${rule.name}${category ? `, categoria ${category.name}` : ''}`}
          className={cn(
            'hover:bg-muted inline-flex items-center gap-1.5 rounded-l-full py-1 pr-1',
            category ? 'pl-1' : 'pl-3',
            FOCUS,
          )}
        >
          {category && <CategoryBadge category={category} />}
          <span className="font-medium">{rule.name}</span>
          {refined && <span className="text-muted-foreground">· {rule.expression}</span>}
          {rule.maxPrice !== undefined && (
            <span className="text-muted-foreground">fino a {euro(rule.maxPrice)}</span>
          )}
        </PopoverTrigger>
        <PopoverContent align="start" className="w-[min(26rem,calc(100vw-2rem))] gap-4">
          <PopoverTitle className="vl-display text-2xl font-bold">{rule.name}</PopoverTitle>
          {open && (
            <RuleEditor
              rule={rule}
              others={others}
              previewable={previewable}
              onSave={(next) => {
                onChange(next);
                setOpen(false);
              }}
              onRemove={() => {
                setOpen(false);
                onRemove();
              }}
              onCancel={() => setOpen(false)}
              onManageCategories={() => {
                setOpen(false);
                onManageCategories();
              }}
            />
          )}
        </PopoverContent>
      </Popover>
      <button
        type="button"
        aria-label={`Togli ${rule.name}`}
        onClick={onRemove}
        className={cn('hover:bg-muted mr-1 rounded-full p-1', FOCUS)}
      >
        <X className="size-3.5" />
      </button>
    </li>
  );
}

export function RuleBar({
  rules,
  onChange,
  labelledBy,
  previewable = true,
}: {
  rules: readonly ProductQuery[];
  onChange: (next: ProductQuery[]) => void;
  labelledBy?: string;
  /** L'anteprima "trova N offerte" cerca nei negozi del preset attivo: solo per quello. */
  previewable?: boolean;
}) {
  const [text, setText] = useState('');
  const [taken, setTaken] = useState(false);
  // L'ultima regola tolta e dov'era: con la sua ricerca e il prezzo massimo, si rimette uguale.
  const [removed, setRemoved] = useState<{ rule: ProductQuery; at: number } | null>(null);
  const [managing, setManaging] = useState(false);
  const hintId = useId();
  const remove = (at: number) => {
    const rule = rules[at];
    if (!rule) return;
    setRemoved({ rule, at });
    onChange(rules.filter((_, j) => j !== at));
  };
  const restore = () => {
    if (!removed) return;
    setRemoved(null);
    // Nel frattempo è stata aggiunta una regola con lo stesso nome: resta quella.
    if (rules.some((r) => sameRuleName(r.name, removed.rule.name))) return;
    onChange(rules.toSpliced(Math.min(removed.at, rules.length), 0, removed.rule));
  };
  /** `typed` is the field as it is now: on a fast Enter the state may not have caught up yet. */
  const add = (typed: string) => {
    const name = typed.trim();
    if (!name) return;
    if (rules.some((r) => sameRuleName(r.name, name))) {
      setTaken(true);
      return;
    }
    onChange([...rules, { name }]);
    setText('');
    setRemoved(null);
  };
  return (
    <div className="grid gap-1.5">
      <ul aria-labelledby={labelledBy} className="flex flex-wrap items-center gap-2">
        {rules.map((r, i) => (
          <RuleChip
            key={r.name}
            rule={r}
            others={rules.filter((_, j) => j !== i)}
            previewable={previewable}
            onChange={(next) => onChange(rules.map((x, j) => (j === i ? next : x)))}
            onRemove={() => remove(i)}
            onManageCategories={() => setManaging(true)}
          />
        ))}
        <li className="min-w-48 flex-1">
          <Input
            aria-label="Aggiungi un prodotto"
            aria-describedby={hintId}
            aria-invalid={taken || undefined}
            placeholder="Aggiungi un prodotto"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setTaken(false);
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              add(e.currentTarget.value);
            }}
            className="bg-background h-8 max-w-sm rounded-full"
          />
        </li>
      </ul>
      <p
        id={hintId}
        role={taken ? 'alert' : undefined}
        className={cn('text-xs', taken ? 'text-destructive' : 'text-muted-foreground')}
      >
        {taken ? NAME_TAKEN : 'Scrivi e premi Invio; tocca un prodotto per rifinire la ricerca.'}
      </p>
      {/* Sempre presente: un lettore di schermo annuncia quello che ci compare dentro. */}
      <p aria-live="polite" className="flex flex-wrap items-center gap-2 text-xs empty:hidden">
        {removed && (
          <>
            Tolto «{removed.rule.name}».
            <button
              type="button"
              onClick={restore}
              className={cn('font-medium underline underline-offset-4', FOCUS)}
            >
              Rimettilo
            </button>
          </>
        )}
      </p>
      <CategoriesDialog open={managing} onOpenChange={setManaging} />
    </div>
  );
}
