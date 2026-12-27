// I mattoncini di «Cosa cercare» come cambiamenti di una regola: una parola nuova è un
// gruppo nuovo, un'alternativa entra nel suo gruppo, un escluso va con gli esclusi.
// Togliere l'ultimo mattoncino di un gruppo toglie il gruppo.

import type { ParsedRule, Term } from '@rc/dc/model';

/** Dove sta un mattoncino: in un gruppo (il suo indice) o tra gli esclusi. */
export interface TermSpot {
  group: number | 'none';
  index: number;
}

export const addGroup = (rule: ParsedRule, term: Term): ParsedRule => ({
  all: [...rule.all, [term]],
  none: rule.none,
});

export const addAlternative = (rule: ParsedRule, group: number, term: Term): ParsedRule => ({
  all: rule.all.map((g, i) => (i === group ? [...g, term] : g)),
  none: rule.none,
});

export const addExcluded = (rule: ParsedRule, term: Term): ParsedRule => ({
  all: rule.all,
  none: [...rule.none, term],
});

/** Sostituisce il mattoncino, o lo toglie (null). */
export function replaceTerm(rule: ParsedRule, spot: TermSpot, term: Term | null): ParsedRule {
  const swap = (terms: readonly Term[]): Term[] =>
    terms.flatMap((t, i) => (i !== spot.index ? [t] : term ? [term] : []));
  if (spot.group === 'none') return { all: rule.all, none: swap(rule.none) };
  const group = spot.group;
  return {
    all: rule.all.flatMap((g, i) => {
      if (i !== group) return [g];
      const next = swap(g);
      return next.length > 0 ? [next] : [];
    }),
    none: rule.none,
  };
}
