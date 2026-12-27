// Il modulo di un prodotto (una regola), nella sua finestra: nome, cosa cercare (a
// mattoncini, `RuleBlocks`), prezzo massimo, categoria; sotto, la regola in chiaro e quante offerte trova mentre si scrive.

import {
  assignCategory,
  categoryOf,
  describeRule,
  MAX_CATEGORIES,
  type ParsedRule,
  type ProductQuery,
  parseRule,
  queryRule,
  ruleToExpression,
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
import { RuleBlocks } from './RuleBlocks.tsx';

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

/** Le parole di una regola, per sapere se due regole cercano la stessa cosa. */
const ruleWords = (rule: ParsedRule) =>
  JSON.stringify([rule.all.map((g) => g.map((t) => t.words)), rule.none.map((t) => t.words)]);

/** La regola come si salva: l'espressione solo se cerca altro dal nome. */
export function ruleOf(
  name: string,
  expression: string,
  maxPrice: number | undefined,
): ProductQuery {
  const n = name.trim();
  const e = expression.trim();
  const same = ruleWords(parseRule(e)) === ruleWords(queryRule({ name: n }));
  return {
    name: n,
    ...(e && !same && { expression: e }),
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
  // I mattoncini. Modificando partono da cosa cerca il prodotto: rinominando restano quelli
  // (l'espressione si salva solo se cerca altro dal nome). Aggiungendo seguono il nome
  // finché non se ne tocca uno (null).
  const [typedRule, setRule] = useState<ParsedRule | null>(rule ? queryRule(rule) : null);
  const parsed = typedRule ?? queryRule({ name });
  const expression = ruleToExpression(parsed);
  const [price, setPrice] = useState(
    rule?.maxPrice === undefined ? '' : String(rule.maxPrice).replace('.', ','),
  );
  const maxPrice = parseMaxPrice(price);
  const empty = parsed.all.length === 0;
  const taken = others.some((o) => sameRuleName(o.name, name));
  const valid = name.trim() !== '' && !taken && !empty && maxPrice !== null;
  const preview = usePreview(
    // Il server toglie le regole senza nome: senza, l'anteprima direbbe sempre 0.
    {
      name: name.trim() || expression,
      expression,
      ...(maxPrice != null && { maxPrice }),
    },
    previewIn,
    !empty && maxPrice !== null,
  );
  return {
    name,
    setName,
    // Un prodotto nuovo prima che si scriva qualcosa: niente regola da descrivere.
    untouched: rule === null && name === '' && typedRule === null,
    setRule,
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
    price: useId(),
    category: useId(),
  };
  const [frozenOthers, setFrozenOthers] = useState<readonly ProductQuery[] | null>(null);
  const {
    name,
    setName,
    untouched,
    setRule,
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
  const saved = useRef(false);
  const newCategory = useRef<HTMLButtonElement>(null);
  const createdCategory = useRef(false);
  return (
    // Su uno schermo basso i campi scorrono, Annulla e Aggiungi restano in vista.
    <form
      className="flex min-h-0 flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        // Una volta sola: il salvataggio partito alla pressione e il clic che segue.
        if (!valid || saved.current) return;
        saved.current = true;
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
        <RuleBlocks rule={parsed} onChange={setRule} />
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
      <DialogFooter
        // Premendo «Salva» con una parola scritta e non ancora aggiunta: la parola entra
        // (il campo perde il fuoco, che il pulsante spento non prenderebbe) e si salva subito
        // dopo, senza aspettare il clic: la frase sotto i mattoncini cambia, la finestra si
        // stringe e il pulsante si sposta sotto il puntatore, e il clic andrebbe perso.
        onPointerDownCapture={(e) => {
          const active = document.activeElement;
          const form = e.currentTarget.closest('form');
          if (!(active instanceof HTMLInputElement) || !form?.contains(active)) return;
          active.blur();
          if ((e.target as Element).closest('button[type="submit"]'))
            requestAnimationFrame(() => form.requestSubmit());
        }}
      >
        <Button type="button" variant="outline" onClick={onCancel}>
          Annulla
        </Button>
        {/* Spento tiene il fuoco, e si vede spento. */}
        <Button
          type="submit"
          disabled={!valid}
          focusableWhenDisabled
          className="aria-disabled:opacity-50"
        >
          {submitLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}
