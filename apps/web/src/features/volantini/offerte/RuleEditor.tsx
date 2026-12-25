// Il modulo di un prodotto (una regola), nella sua finestra: nome, cosa cercare, prezzo
// massimo, categoria; sotto, la regola in chiaro e quante offerte trova mentre si scrive.

import {
  assignCategory,
  categoryOf,
  describeRule,
  MAX_CATEGORIES,
  type ProductQuery,
  parseRule,
  ruleExpression,
  sameRuleName,
} from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import { DialogFooter } from '@rc/ui/components/dialog';
import { Input } from '@rc/ui/components/input';
import { Label } from '@rc/ui/components/label';
import { Plus } from 'lucide-react';
import { type ReactNode, type Ref, useEffect, useId, useRef, useState } from 'react';

import { CategoryEditor } from '../categorie/CategoryEditor.tsx';
import { CategorySelect } from '../components/CategorySelect.tsx';
import { euro } from '../lib/price.ts';
import { useVolantini } from '../lib/useVolantini.tsx';

export const NAME_TAKEN = "C'è già un prodotto con questo nome";

/** "3,50" o "3.50" → 3.5; vuoto → undefined; altro → null (non valido). */
export function parseMaxPrice(raw: string): number | undefined | null {
  const text = raw
    .trim()
    .replace(/\s*€\s*/, '')
    .replace(',', '.');
  if (!text) return undefined;
  const n = Number(text);
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** La regola come si salva: l'espressione solo se dice altro dal nome. */
export function ruleOf(
  name: string,
  expression: string,
  maxPrice: number | undefined,
): ProductQuery {
  const n = name.trim();
  const e = expression.trim();
  return {
    name: n,
    ...(e && e !== n && { expression: e }),
    ...(maxPrice !== undefined && { maxPrice }),
  };
}

/** Quante offerte trova la regola, 250 ms dopo l'ultima modifica; null finché non si sa. */
function usePreview(
  rule: ProductQuery,
  slugs: readonly string[] | null,
  valid: boolean,
): number | null | 'waiting' {
  const { previewRule } = useVolantini();
  const [count, setCount] = useState<number | null | 'waiting'>(null);
  const key = JSON.stringify([rule, slugs]);
  const enabled = slugs !== null && valid;
  // biome-ignore lint/correctness/useExhaustiveDependencies: key è la regola coi negozi; previewRule cambia a ogni render
  useEffect(() => {
    if (!enabled) {
      setCount(null);
      return;
    }
    let current = true;
    setCount('waiting');
    const timer = setTimeout(() => {
      void previewRule(rule, slugs).then((n) => {
        if (current) setCount(n);
      });
    }, 250);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [key, enabled]);
  return count;
}

/**
 * La categoria nell'editor. Finché non la si sceglie è quella del nome scritto
 * o, se non ne ha, quella del nome di prima (rinominando, segue il prodotto).
 * Le categorie valgono per tutti i preset: `saveCategory` salva quella che il
 * menu mostra, insieme al prodotto.
 */
function useRuleCategory(original: string, name: string) {
  const { categories, changeCategories } = useVolantini();
  const [chosen, setChosen] = useState<string | null | undefined>(undefined);
  const category =
    chosen !== undefined
      ? chosen
      : (categoryOf(categories, name)?.id ?? categoryOf(categories, original)?.id ?? null);
  const saveCategory = (savedName: string) => {
    if (category !== (categoryOf(categories, savedName)?.id ?? null))
      changeCategories((c) => assignCategory(c, savedName, category));
  };
  return { category, choose: setChosen, saveCategory };
}

/** I campi del modulo e cosa ne viene: la regola, se è valida, l'anteprima. */
function useRuleForm(
  rule: ProductQuery | null,
  others: readonly ProductQuery[],
  previewIn: readonly string[] | null,
) {
  const [name, setName] = useState(rule?.name ?? '');
  // Modificando parte dal nome: rinominando, cosa cerca resta quello (si salva solo se è
  // diverso dal nome). Aggiungendo segue il nome finché non lo si cambia (null).
  const [typedExpression, setExpression] = useState<string | null>(
    rule ? (rule.expression ?? rule.name) : null,
  );
  const expression = typedExpression ?? name;
  const [price, setPrice] = useState(
    rule?.maxPrice === undefined ? '' : String(rule.maxPrice).replace('.', ','),
  );
  const maxPrice = parseMaxPrice(price);
  const effective = ruleExpression({ name, expression });
  const parsed = parseRule(effective);
  const empty = parsed.any.length === 0;
  const taken = others.some((o) => sameRuleName(o.name, name));
  const valid = name.trim() !== '' && !taken && !empty && maxPrice !== null;
  const preview = usePreview(
    // Il server toglie le regole senza nome: senza, l'anteprima direbbe sempre 0.
    {
      name: name.trim() || effective,
      expression: effective,
      ...(maxPrice != null && { maxPrice }),
    },
    previewIn,
    !empty && maxPrice !== null,
  );
  return {
    name,
    setName,
    // Un prodotto nuovo prima che si scriva qualcosa: niente regola da descrivere.
    untouched: rule === null && name === '' && typedExpression === null,
    expression,
    setExpression,
    price,
    setPrice,
    maxPrice,
    parsed,
    empty,
    taken,
    valid,
    preview,
    result: () => ruleOf(name, expression, maxPrice ?? undefined),
  };
}

export function RuleEditor({
  rule,
  others,
  onSave,
  onCancel,
  submitLabel,
  previewIn = null,
  lead,
  nameRef,
}: {
  /** Il prodotto da modificare; null: uno nuovo. */
  rule: ProductQuery | null;
  /** I negozi in cui contare quante offerte trova; null: non lo si mostra. */
  previewIn?: readonly string[] | null;
  /** Le altre regole del preset: il nome non deve ripeterne uno. */
  others: readonly ProductQuery[];
  onSave: (next: ProductQuery) => void;
  onCancel: () => void;
  submitLabel: 'Aggiungi' | 'Salva';
  /** Un campo prima del nome (il preset), che scorre con gli altri. */
  lead?: ReactNode;
  /** Il campo del nome: la finestra parte da lì. */
  nameRef?: Ref<HTMLInputElement> | undefined;
}) {
  const ids = {
    name: useId(),
    expression: useId(),
    price: useId(),
    hint: useId(),
    category: useId(),
  };
  const [frozenOthers, setFrozenOthers] = useState<readonly ProductQuery[] | null>(null);
  const {
    name,
    setName,
    untouched,
    expression,
    setExpression,
    price,
    setPrice,
    maxPrice,
    parsed,
    empty,
    taken,
    valid,
    preview,
    result,
  } = useRuleForm(rule, frozenOthers ?? others, previewIn);
  const { category, choose, saveCategory } = useRuleCategory(rule?.name ?? '', name);
  const { categories } = useVolantini();
  const [creating, setCreating] = useState(false);
  const newCategory = useRef<HTMLButtonElement>(null);
  const createdCategory = useRef(false);
  return (
    // Su uno schermo basso i campi scorrono, Annulla e Aggiungi restano in vista.
    <form
      className="flex min-h-0 flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!valid) return;
        // La finestra si chiude con un'animazione, e intanto il prodotto è già nel
        // preset: il controllo del nome resta quello di adesso, senza dire «già usato».
        setFrozenOthers(others);
        const next = result();
        saveCategory(next.name);
        onSave(next);
      }}
    >
      <div className="-m-1 grid min-h-0 flex-1 gap-4 overflow-y-auto p-1">
        {lead}
        <div className="grid gap-2">
          <Label htmlFor={ids.name}>Nome</Label>
          <Input
            ref={nameRef}
            id={ids.name}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          {taken && (
            <p role="alert" className="text-destructive text-xs">
              {NAME_TAKEN}
            </p>
          )}
        </div>
        <div className="grid gap-2">
          <Label htmlFor={ids.expression}>Cosa cercare</Label>
          <Input
            id={ids.expression}
            value={expression}
            placeholder={name.trim() || 'pizza or italpizza -buitoni'}
            aria-describedby={ids.hint}
            onChange={(e) => setExpression(e.target.value)}
          />
          <p id={ids.hint} className="text-muted-foreground text-xs">
            Di solito basta il nome. Per affinare: <code>or</code> per le alternative (
            <code>latte or yogurt</code>), <code>-parola</code> per escludere (<code>-soia</code>),
            le virgolette per le parole di fila (<code>"latte intero"</code>).
          </p>
        </div>
        <div className="grid gap-2">
          <Label htmlFor={ids.price}>Prezzo massimo</Label>
          <Input
            id={ids.price}
            value={price}
            inputMode="decimal"
            placeholder="nessuno"
            className="max-w-32"
            onChange={(e) => setPrice(e.target.value)}
          />
          {maxPrice === null && (
            <p className="text-destructive text-xs">Scrivi un prezzo, per esempio 3,50</p>
          )}
        </div>
        <div className="grid gap-2">
          <Label htmlFor={ids.category}>Categoria</Label>
          {/* Senza categorie il menu avrebbe solo «Nessuna»: se ne crea una da qui. */}
          <div className="flex flex-wrap items-center gap-2">
            <CategorySelect
              id={ids.category}
              label="Categoria"
              size="default"
              value={category}
              onChange={choose}
            />
            <Button
              type="button"
              variant="ghost"
              disabled={categories.list.length >= MAX_CATEGORIES}
              ref={newCategory}
              onClick={() => {
                createdCategory.current = false;
                setCreating(true);
              }}
            >
              <Plus /> Nuova categoria
            </Button>
          </div>
          <CategoryEditor
            category={null}
            open={creating}
            onOpenChange={setCreating}
            // Creata, la categoria è scelta nel menu: il fuoco va lì. Annullata, torna al pulsante.
            finalFocus={() =>
              createdCategory.current ? document.getElementById(ids.category) : newCategory.current
            }
            onSaved={(saved) => {
              createdCategory.current = true;
              choose(saved.id);
            }}
          />
        </div>
        <div
          aria-live="polite"
          className="bg-muted grid gap-1 rounded-md px-3 py-2 text-sm empty:hidden"
        >
          {!untouched && (
            <>
              <p className={empty ? 'text-destructive' : undefined}>
                {describeRule(parsed)}
                {!empty && typeof maxPrice === 'number' && `, fino a ${euro(maxPrice)}`}
              </p>
              {typeof preview === 'number' && (
                <p className="text-muted-foreground">
                  trova {preview} offert{preview === 1 ? 'a' : 'e'}
                </p>
              )}
              {preview === 'waiting' && <p className="text-muted-foreground">…</p>}
            </>
          )}
        </div>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Annulla
        </Button>
        <Button type="submit" disabled={!valid}>
          {submitLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}
