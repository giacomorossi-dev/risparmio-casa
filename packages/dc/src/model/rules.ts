// Le regole di ricerca dei prodotti. Ogni parola vale dall'inizio di una parola del
// nome, senza maiuscole né accenti; lo spazio vuol dire "e", `(a or b)` è un gruppo di
// alternative (ne basta una), `-parola` o `-"frase"` esclude (per tutta la regola),
// `"frase"` vuole le parole una dopo l'altra. Nella finestra del prodotto la regola si
// costruisce a mattoncini (un gruppo per riga, gli esclusi a parte) e si salva con
// `ruleToExpression`. Le espressioni di prima, con `or` fuori dalle parentesi
// (alternative di gruppi, dall'importazione di dove-conviene), valgono come allora:
// si riscrivono in gruppi equivalenti. Non dà mai errori: un'espressione senza parole
// da cercare non trova niente.
import type { ProductQuery } from './types.ts';

/** Una parola o una frase da cercare. */
export interface Term {
  /** Le parole, in minuscolo e senza accenti, una dopo l'altra. */
  words: readonly string[];
  /** Com'è stata scritta, senza virgolette: per la descrizione e per i mattoncini. */
  text: string;
}

export interface ParsedRule {
  /** I gruppi, uno per mattoncino o riga di mattoncini: ci devono essere tutti, di ognuno basta un termine. */
  all: readonly (readonly Term[])[];
  /** I termini esclusi: un nome che ne contiene uno non passa, qualunque cosa trovino i gruppi. */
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
const isBreak = (c: string | undefined) => isSpace(c) || c === '(' || c === ')';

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
  while (i < s.length && !isBreak(s[i])) i++;
  return { text: s.slice(start, i), quoted: false, excluded, next: Math.max(i, at + 1) };
}

type Group = readonly Term[];

const termKey = (t: Term) => t.words.join(' ');

/** L'unione di due gruppi, senza termini ripetuti. */
const union = (a: Group, b: Group): Group => {
  const keys = new Set(a.map(termKey));
  return [...a, ...b.filter((t) => !keys.has(termKey(t)))];
};

/** Un gruppo che contiene tutti i termini di un altro è di troppo: basta l'altro. */
const absorb = (groups: readonly Group[]): Group[] => {
  const keys = groups.map((g) => new Set(g.map(termKey)));
  /** Il gruppo i contiene tutti i termini del gruppo j. */
  const covers = (i: number, j: number) =>
    [...(keys[j] ?? [])].every((k) => keys[i]?.has(k) ?? false);
  // Uguali: resta il primo.
  return groups.filter(
    (_, i) => !groups.some((__, j) => j !== i && covers(i, j) && (!covers(j, i) || j < i)),
  );
};

/** Oltre tanti gruppi ci si ferma: solo un'espressione vecchia e strana ci arriva. */
const MAX_GROUPS = 64;

/** (A1 e A2) oppure (B1 e B2) → gruppi equivalenti: uno per ogni scelta di un gruppo per alternativa. */
function distribute(alternatives: readonly (readonly Group[])[]): Group[] {
  const [first, ...rest] = alternatives;
  if (!first) return [];
  if (rest.length === 0) return [...first];
  let groups: Group[] = [...first];
  for (const alternative of rest) {
    groups = groups.flatMap((g) => alternative.map((a) => union(g, a))).slice(0, MAX_GROUPS);
  }
  return absorb(groups);
}

/** Chi legge un'espressione: le alternative di prima, i gruppi, gli esclusi. */
function ruleReader() {
  const alternatives: Group[][] = [];
  const none: Term[] = [];
  let current: Group[] = [];
  let group: Term[] | null = null;
  const closeGroup = () => {
    if (group && group.length > 0) current.push(group);
    group = null;
  };
  const closeAlternative = () => {
    closeGroup();
    if (current.length > 0) alternatives.push(current);
    current = [];
  };
  return {
    // Le parentesi non si annidano: una aperta dentro un gruppo non conta.
    open: () => {
      group ??= [];
    },
    close: closeGroup,
    /** `or`: dentro un gruppo le alternative ci sono già; fuori, chiude un'alternativa di prima. */
    or: () => {
      if (group === null) closeAlternative();
    },
    add: (term: Term, excluded: boolean) => {
      if (excluded) none.push(term);
      else if (group !== null) group.push(term);
      else current.push([term]);
    },
    result: (): ParsedRule => {
      closeAlternative();
      return { all: distribute(alternatives), none };
    },
  };
}

export function parseRule(expression: string): ParsedRule {
  const reader = ruleReader();
  let i = 0;
  while (i < expression.length) {
    const c = expression[i];
    if (c === '(') reader.open();
    else if (c === ')') reader.close();
    if (isBreak(c)) {
      i++;
      continue;
    }
    const token = readToken(expression, i);
    i = token.next;
    if (!token.excluded && !token.quoted && token.text.toLowerCase() === 'or') reader.or();
    else {
      const words = foldWords(token.text);
      if (words.length > 0) reader.add({ words, text: token.text.trim() }, token.excluded);
    }
  }
  return reader.result();
}

/** Un mattoncino scritto: le parole, senza quello che la sintassi userebbe (meno davanti, virgolette, parentesi). */
export function termOf(raw: string): Term | null {
  const text = raw
    .replace(/["()]/g, ' ')
    .replace(/^[\s-]+/, '')
    .replace(/\s+/g, ' ')
    .trim();
  const words = foldWords(text);
  return words.length === 0 ? null : { words, text };
}

/** Un termine come si scrive nell'espressione: fra virgolette se ha spazi o è la parola `or`. */
const written = (t: Term): string =>
  /\s/.test(t.text) || t.text.toLowerCase() === 'or' ? `"${t.text}"` : t.text;

/** I mattoncini come si salvano: `(a or b) c -d`. `parseRule` la rilegge uguale. */
export function ruleToExpression(rule: ParsedRule): string {
  const groups = rule.all.map((g) =>
    g.length > 1 ? `(${g.map(written).join(' or ')})` : g.map(written).join(''),
  );
  const excluded = rule.none.map((t) => `-${written(t)}`);
  return [...groups, ...excluded].join(' ');
}

/** Il termine a partire da una parola del nome: ogni sua parola è l'inizio di una parola del nome, in fila. */
const foundIn = (names: readonly string[], term: Term): boolean =>
  names.some((_, i) => term.words.every((w, k) => names[i + k]?.startsWith(w) ?? false));

export function matchesRule(productName: string, rule: ParsedRule): boolean {
  if (rule.all.length === 0) return false;
  const names = foldWords(productName);
  return (
    rule.all.every((group) => group.some((t) => foundIn(names, t))) &&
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

/**
 * La regola in chiaro: "trova pizza, italpizza o regina; esclude buitoni", o con più
 * gruppi "trova (spaghetti o penne) e barilla".
 */
export function describeRule(rule: ParsedRule): string {
  if (rule.all.length === 0) return 'non trova niente: aggiungi almeno una parola da cercare';
  const groups = rule.all.map((g) => list(g.map(shown), 'o'));
  const found =
    rule.all.length === 1
      ? groups.join('')
      : rule.all.map((g, i) => (g.length > 1 ? `(${groups[i]})` : groups[i])).join(' e ');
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
