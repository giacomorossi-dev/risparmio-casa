// Le regole di ricerca dei prodotti: la sintassi dei motori di ricerca, quella
// che Postgres chiama "websearch". Ogni parola vale dall'inizio di una parola
// del nome, senza maiuscole né accenti; lo spazio vuol dire "e", `or` separa le
// alternative, `-parola` o `-"frase"` esclude (per tutta la regola), `"frase"`
// vuole le parole una dopo l'altra. Non dà mai errori: un'espressione senza
// parole da cercare non trova niente.
import type { ProductQuery } from './types.ts';

/** Una parola o una frase da cercare. */
export interface Term {
  /** Le parole, in minuscolo e senza accenti, una dopo l'altra. */
  words: readonly string[];
  /** Com'è stata scritta, senza virgolette: per la descrizione. */
  text: string;
}

export interface ParsedRule {
  /** Le alternative, separate da `or`: in ognuna devono esserci tutti i termini. */
  any: readonly (readonly Term[])[];
  /** I termini esclusi: un nome che ne contiene uno non passa, qualunque alternativa trovi. */
  none: readonly Term[];
}

/** Le parole di un testo: minuscole, senza accenti, separate da tutto ciò che non è lettera o cifra. */
export const foldWords = (s: string): string[] =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

const isSpace = (c: string | undefined) => c !== undefined && /\s/.test(c);

/** Un pezzo dell'espressione: una parola, o una frase fra virgolette, forse col meno davanti. */
interface Token {
  text: string;
  quoted: boolean;
  excluded: boolean;
  /** Dove riprendere a leggere. */
  next: number;
}

function readToken(s: string, at: number): Token {
  let i = at;
  const excluded = s[i] === '-';
  if (excluded) i++;
  if (s[i] === '"') {
    const end = s.indexOf('"', i + 1);
    const stop = end === -1 ? s.length : end;
    return { text: s.slice(i + 1, stop), quoted: true, excluded, next: stop + 1 };
  }
  const start = i;
  while (i < s.length && !isSpace(s[i])) i++;
  return { text: s.slice(start, i), quoted: false, excluded, next: i };
}

export function parseRule(expression: string): ParsedRule {
  const any: Term[][] = [];
  const none: Term[] = [];
  let current: Term[] = [];
  const closeAlternative = () => {
    if (current.length > 0) any.push(current);
    current = [];
  };
  let i = 0;
  while (i < expression.length) {
    if (isSpace(expression[i])) {
      i++;
      continue;
    }
    const token = readToken(expression, i);
    i = token.next;
    if (!token.excluded && !token.quoted && token.text.toLowerCase() === 'or') {
      closeAlternative();
      continue;
    }
    const words = foldWords(token.text);
    if (words.length === 0) continue;
    const term = { words, text: token.text.trim() };
    if (token.excluded) none.push(term);
    else current.push(term);
  }
  closeAlternative();
  return { any, none };
}

/** Il termine a partire da una parola del nome: ogni sua parola è l'inizio di una parola del nome, in fila. */
const foundIn = (names: readonly string[], term: Term): boolean =>
  names.some((_, i) => term.words.every((w, k) => names[i + k]?.startsWith(w) ?? false));

export function matchesRule(productName: string, rule: ParsedRule): boolean {
  if (rule.any.length === 0) return false;
  const names = foldWords(productName);
  return (
    rule.any.some((alternative) => alternative.every((t) => foundIn(names, t))) &&
    !rule.none.some((t) => foundIn(names, t))
  );
}

const shown = (t: Term): string => {
  const text = t.text.toLocaleLowerCase('it');
  return t.words.length > 1 ? `«${text}»` : text;
};

/** "a, b o c": l'ultimo con `last`. */
const list = (items: readonly string[], last: string): string =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} ${last} ${items.at(-1)}`;

/** La regola in chiaro: "trova pizza, italpizza o regina; esclude buitoni". */
export function describeRule(rule: ParsedRule): string {
  if (rule.any.length === 0) return 'non trova niente: scrivi almeno una parola da cercare';
  const alternatives = rule.any.map((alt) => alt.map(shown).join(' e '));
  const found = rule.any.some((alt) => alt.length > 1)
    ? alternatives.join(' oppure ')
    : list(alternatives, 'o');
  const excluded = rule.none.length > 0 ? `; esclude ${list(rule.none.map(shown), 'e')}` : '';
  return `trova ${found}${excluded}`;
}

/** Cosa cerca un prodotto del preset: la sua espressione, o il nome se non ne ha. */
export const ruleExpression = (q: ProductQuery): string => q.expression?.trim() || q.name.trim();

/** Un prodotto del preset pronto per il confronto. */
export interface CompiledRule {
  /** Il nome, come titolo dei risultati. */
  label: string;
  rule: ParsedRule;
  maxPrice?: number | undefined;
}

/** I prodotti del preset come regole; quelli senza nome si saltano. */
export const compileRules = (products: readonly ProductQuery[]): CompiledRule[] =>
  products.flatMap((p) => {
    const label = p.name.trim();
    if (!label) return [];
    return [{ label, rule: parseRule(ruleExpression(p)), maxPrice: p.maxPrice }];
  });

/** Due nomi di prodotto uguali per la ricerca: senza maiuscole, accenti e spazi doppi. */
export const sameRuleName = (a: string, b: string): boolean =>
  foldWords(a).join(' ') === foldWords(b).join(' ');
