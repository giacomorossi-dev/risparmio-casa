// «Cosa cercare» a mattoncini, nella finestra del prodotto: le righe che il nome deve
// contenere (tutte; in una riga basta una delle parole) e le parole che non deve
// contenere. Un clic sul mattoncino lo modifica (vuoto e Invio lo toglie), la × lo toglie; «oppure», «Aggiungi una
// parola» e «Aggiungi» aprono un campo piccolo (Invio aggiunge e resta aperto, Esc chiude).

import { type ParsedRule, type Term, termOf } from '@rc/dc/model';
import { Button } from '@rc/ui/components/button';
import { Input } from '@rc/ui/components/input';
import { cn } from '@rc/ui/lib/utils';
import { Plus, X } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';

import {
  addAlternative,
  addExcluded,
  addGroup,
  replaceTerm,
  type TermSpot,
} from '../lib/ruleBlocks.ts';

/** Il campo aperto: per una parola nuova, un'alternativa, un escluso, o per modificare un mattoncino. */
type Open =
  | { kind: 'group' }
  | { kind: 'alt'; group: number }
  | { kind: 'exclude' }
  | ({ kind: 'edit' } & TermSpot);

const spotKey = (s: TermSpot) => `term-${s.group}-${s.index}`;
const ADD_GROUP = 'add-group';
const ADD_EXCLUDE = 'add-exclude';
const altKey = (group: number) => `add-alt-${group}`;

/** Il campo piccolo: Invio aggiunge (e, se `keepOpen`, si svuota per la parola dopo), Esc chiude. */
function TermInput({
  label,
  initial = '',
  keepOpen,
  onCommit,
  onClose,
}: {
  label: string;
  initial?: string;
  keepOpen: boolean;
  /** null: il campo è vuoto (modificando, toglie il mattoncino). */
  onCommit: (term: Term | null) => void;
  /** `refocus`: chiuso da tastiera, il fuoco torna dove serve; uscendo col mouse resta dov'è. */
  onClose: (refocus: boolean) => void;
}) {
  const [value, setValue] = useState(initial);
  const ref = useRef<HTMLInputElement>(null);
  const closing = useRef(false);
  useEffect(() => {
    ref.current?.focus();
    ref.current?.select();
  }, []);
  const close = (refocus: boolean) => {
    closing.current = true;
    onClose(refocus);
  };
  return (
    <Input
      ref={ref}
      aria-label={label}
      value={value}
      placeholder="una o più parole"
      className="h-7 w-44 px-2"
      onChange={(e) => setValue(e.target.value)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          // Non è il modulo da salvare: Invio aggiunge la parola.
          e.preventDefault();
          const term = termOf(value);
          if (keepOpen) {
            if (term) onCommit(term);
            setValue('');
          } else {
            onCommit(term);
            close(true);
          }
        } else if (e.key === 'Escape') {
          // Chiude il campo, non la finestra.
          e.preventDefault();
          e.stopPropagation();
          close(true);
        }
      }}
      onBlur={() => {
        if (closing.current) return;
        // Uscendo, quello che c'è scritto vale; vuoto non toglie niente (lo fanno Invio e la
        // ×): un mattoncino tolto mentre si clicca altrove sposterebbe gli altri sotto il puntatore.
        const term = termOf(value);
        if (term) onCommit(term);
        close(false);
      }}
    />
  );
}

function Block({
  term,
  excluded,
  focusKey,
  onEdit,
  onRemove,
}: {
  term: Term;
  excluded: boolean;
  focusKey: string;
  onEdit: () => void;
  onRemove: () => void;
}) {
  return (
    <span
      className={cn(
        'inline-flex h-7 items-center rounded-md border text-sm',
        excluded
          ? 'border-destructive/30 bg-destructive/5 text-destructive'
          : 'bg-secondary text-secondary-foreground border-transparent',
      )}
    >
      <button
        type="button"
        data-focus={focusKey}
        aria-label={`Modifica «${term.text}»`}
        onClick={onEdit}
        className="focus-visible:ring-ring/50 h-full rounded-l-md pr-1 pl-2 outline-none focus-visible:ring-3"
      >
        {term.text}
      </button>
      <button
        type="button"
        aria-label={`Togli «${term.text}»`}
        onClick={onRemove}
        className="focus-visible:ring-ring/50 grid h-full place-items-center rounded-r-md pr-2 pl-1 opacity-70 outline-none hover:opacity-100 focus-visible:ring-3"
      >
        <X className="size-3.5" />
      </button>
    </span>
  );
}

function AddButton({
  focusKey,
  label,
  children,
  onClick,
  first = false,
}: {
  focusKey: string;
  label: string;
  children: ReactNode;
  onClick: () => void;
  /** In testa alla riga: il «+» si allinea ai mattoncini, annullando il margine del pulsante. */
  first?: boolean;
}) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="xs"
      className={first ? '-ml-2' : undefined}
      data-focus={focusKey}
      aria-label={label}
      onClick={onClick}
    >
      <Plus /> {children}
    </Button>
  );
}

export function RuleBlocks({
  rule,
  onChange,
}: {
  rule: ParsedRule;
  onChange: (next: ParsedRule) => void;
}) {
  const hint = useId();
  const [open, setOpen] = useState<Open | null>(null);
  const root = useRef<HTMLFieldSetElement>(null);
  // Dopo un'azione da tastiera il fuoco va su questo elemento, a render fatto.
  const focusNext = useRef<string | null>(null);
  useEffect(() => {
    const key = focusNext.current;
    if (key === null) return;
    focusNext.current = null;
    root.current?.querySelector<HTMLElement>(`[data-focus="${key}"]`)?.focus();
  });
  // Svuotando un mattoncino lo si toglie: il fuoco va dove andrebbe con la sua ×.
  const removedFocus = useRef<string | null>(null);
  const closeTo = (key: string) => (refocus: boolean) => {
    setOpen(null);
    if (refocus) focusNext.current = removedFocus.current ?? key;
    removedFocus.current = null;
  };
  const isOpen = (o: Open) => JSON.stringify(open) === JSON.stringify(o);
  /** Dove va il fuoco tolto un mattoncino: il gruppo c'è ancora, sul suo «oppure»; se no, sul pulsante per aggiungere. */
  const afterRemove = (spot: TermSpot): string => {
    if (spot.group === 'none') return ADD_EXCLUDE;
    return (rule.all[spot.group]?.length ?? 0) > 1 ? altKey(spot.group) : ADD_GROUP;
  };
  const remove = (spot: TermSpot) => {
    onChange(replaceTerm(rule, spot, null));
    focusNext.current = afterRemove(spot);
  };

  const block = (term: Term, spot: TermSpot) => {
    const editing = { kind: 'edit' as const, ...spot };
    return isOpen(editing) ? (
      <TermInput
        key={spotKey(spot)}
        label={`Modifica «${term.text}»`}
        initial={term.text}
        keepOpen={false}
        onCommit={(t) => {
          onChange(replaceTerm(rule, spot, t));
          if (!t) removedFocus.current = afterRemove(spot);
        }}
        onClose={closeTo(spotKey(spot))}
      />
    ) : (
      <Block
        key={spotKey(spot)}
        term={term}
        excluded={spot.group === 'none'}
        focusKey={spotKey(spot)}
        onEdit={() => setOpen(editing)}
        onRemove={() => remove(spot)}
      />
    );
  };

  return (
    <fieldset ref={root} className="grid gap-3" aria-describedby={hint}>
      <legend className="mb-2 text-sm leading-none font-medium">Cosa cercare</legend>
      <fieldset className="grid gap-2">
        <legend className="text-muted-foreground mb-2 text-xs">Deve contenere</legend>
        {rule.all.map((group, g) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: i gruppi non hanno un id; l'indice è il loro posto nella regola.
          <div key={g} className="flex flex-wrap items-center gap-2">
            {group.map((term, i) => (
              <span key={spotKey({ group: g, index: i })} className="contents">
                {i > 0 && <span className="text-muted-foreground text-xs">o</span>}
                {block(term, { group: g, index: i })}
              </span>
            ))}
            {isOpen({ kind: 'alt', group: g }) ? (
              <TermInput
                label={`Alternativa a «${group[0]?.text ?? ''}»`}
                keepOpen
                onCommit={(t) => t && onChange(addAlternative(rule, g, t))}
                onClose={closeTo(altKey(g))}
              />
            ) : (
              <AddButton
                focusKey={altKey(g)}
                label={`Aggiungi un'alternativa a «${group[0]?.text ?? ''}»`}
                onClick={() => setOpen({ kind: 'alt', group: g })}
              >
                oppure
              </AddButton>
            )}
          </div>
        ))}
        <div>
          {isOpen({ kind: 'group' }) ? (
            <TermInput
              label="Parola da cercare"
              keepOpen
              onCommit={(t) => t && onChange(addGroup(rule, t))}
              onClose={closeTo(ADD_GROUP)}
            />
          ) : (
            <AddButton
              focusKey={ADD_GROUP}
              label="Aggiungi una parola da cercare"
              first
              onClick={() => setOpen({ kind: 'group' })}
            >
              Aggiungi una parola
            </AddButton>
          )}
        </div>
      </fieldset>
      <fieldset className="grid gap-2">
        <legend className="text-muted-foreground mb-2 text-xs">Non deve contenere</legend>
        <div className="flex flex-wrap items-center gap-2">
          {rule.none.map((term, i) => block(term, { group: 'none', index: i }))}
          {isOpen({ kind: 'exclude' }) ? (
            <TermInput
              label="Parola da escludere"
              keepOpen
              onCommit={(t) => t && onChange(addExcluded(rule, t))}
              onClose={closeTo(ADD_EXCLUDE)}
            />
          ) : (
            <AddButton
              focusKey={ADD_EXCLUDE}
              label="Aggiungi una parola da escludere"
              first={rule.none.length === 0}
              onClick={() => setOpen({ kind: 'exclude' })}
            >
              Aggiungi
            </AddButton>
          )}
        </div>
      </fieldset>
      <p id={hint} className="text-muted-foreground text-xs">
        Ci devono essere tutte le righe; in una riga basta una delle parole. Due parole nello stesso
        mattoncino vanno una dopo l’altra.
      </p>
    </fieldset>
  );
}
