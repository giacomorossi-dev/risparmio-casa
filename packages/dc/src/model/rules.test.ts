import { describe, expect, test } from 'vitest';
import {
  compileRules,
  describeRule,
  matchesRule,
  type ParsedRule,
  parseRule,
  queryRule,
  ruleToExpression,
  sameRuleName,
  termOf,
} from './rules.ts';

const words = (r: ParsedRule) => ({
  all: r.all.map((group) => group.map((t) => t.words)),
  none: r.none.map((t) => t.words),
});

describe('parseRule', () => {
  // Ogni gruppo è un elenco di alternative: ci devono essere tutti i gruppi, di ognuno basta una.
  test.each<[string, string[][][], string[][]]>([
    ['pizza', [[['pizza']]], []],
    ['pizza margherita', [[['pizza']], [['margherita']]], []],
    ['(pizza or italpizza) -buitoni', [[['pizza'], ['italpizza']]], [['buitoni']]],
    ['latte (intero or scremato)', [[['latte']], [['intero'], ['scremato']]], []],
    ['(a or "b c")', [[['a'], ['b', 'c']]], []],
    ['( latte )', [[['latte']]], []],
    ['(latte', [[['latte']]], []],
    [')', [], []],
    ['()', [], []],
    ['(-soia latte)', [[['latte']]], [['soia']]],
    ['((pasta) or riso)', [[['pasta'], ['riso']]], []],
    // Le espressioni di prima, con `or` fuori dalle parentesi, valgono come allora.
    ['pizza OR regina', [[['pizza'], ['regina']]], []],
    [
      'pizza or italpizza or regina -buitoni',
      [[['pizza'], ['italpizza'], ['regina']]],
      [['buitoni']],
    ],
    [
      'pizza margherita or regina',
      [
        [['pizza'], ['regina']],
        [['margherita'], ['regina']],
      ],
      [],
    ],
    ['latte or latte intero', [[['latte']]], []],
    ['pizza -buitoni', [[['pizza']]], [['buitoni']]],
    ['"pizza margherita"', [[['pizza', 'margherita']]], []],
    ['-"pizza margherita" pizza', [[['pizza']]], [['pizza', 'margherita']]],
    ['"pizza marg', [[['pizza', 'marg']]], []],
    ['or pizza or or', [[['pizza']]], []],
    ['Caffè', [[['caffe']]], []],
    ['coca-cola', [[['coca', 'cola']]], []],
    ['pizza -', [[['pizza']]], []],
    ['', [], []],
    ['-buitoni', [], [['buitoni']]],
    ['!! ""', [], []],
    // Un gruppo col meno davanti: nessuna delle sue parole (non «una di loro»).
    ['latte -(capra or pecora)', [[['latte']]], [['capra'], ['pecora']]],
    ['latte -(capra pecora)', [[['latte']]], [['capra'], ['pecora']]],
    ['-(capra or "latte di pecora") latte', [[['latte']]], [['capra'], ['latte', 'di', 'pecora']]],
    ['-( ) latte', [[['latte']]], []],
  ])('%j', (input, all, none) => {
    expect(words(parseRule(input))).toEqual({ all, none });
  });

  test('molte alternative di prima: si semplifica a ogni passo, senza perdere niente', () => {
    expect(
      words(
        parseRule(
          'pasta barilla spaghetti or pasta barilla penne or pasta barilla fusilli or pasta barilla rigatoni',
        ),
      ),
    ).toEqual({
      all: [[['pasta']], [['barilla']], [['spaghetti'], ['penne'], ['fusilli'], ['rigatoni']]],
      none: [],
    });
    const milk = parseRule(
      'latte intero or latte scremato or latte parzialmente or latte zymil or latte bio or latte fresco or latte uht',
    );
    expect(milk.all).toHaveLength(2);
    expect(matchesRule('Latte fresco Granarolo', milk)).toBe(true);
    expect(matchesRule('Latte di capra', milk)).toBe(false);
  });

  test('troppi gruppi anche semplificando: vale la prima alternativa, che cerca di meno', () => {
    const rule = parseRule(Array.from({ length: 7 }, (_, i) => `a${i} b${i}`).join(' or '));
    expect(words(rule)).toEqual({ all: [[['a0']], [['b0']]], none: [] });
    expect(matchesRule('a0 b0', rule)).toBe(true);
    expect(matchesRule('a1 b1', rule)).toBe(false);
  });

  test('keeps the text as typed, for the description', () => {
    expect(parseRule('Caffè -"Gran Crema"')).toEqual({
      all: [[{ words: ['caffe'], text: 'Caffè' }]],
      none: [{ words: ['gran', 'crema'], text: 'Gran Crema' }],
    });
  });
});

describe('queryRule', () => {
  // Il nome si legge com'era: le parentesi non fanno gruppi, `or` sì (come prima).
  test.each<[string, string[][][]]>([
    ['Yogurt (bianco intero)', [[['yogurt']], [['bianco']], [['intero']]]],
    ['pasta(barilla)', [[['pasta', 'barilla']]]],
    ['pizza or regina', [[['pizza'], ['regina']]]],
  ])('nome %j', (name, all) => {
    expect(words(queryRule({ name })).all).toEqual(all);
  });

  test('le parentesi del nome non restano nel testo mostrato', () => {
    const rule = queryRule({ name: 'Yogurt (bianco intero) pasta(barilla)' });
    expect(rule.all.map((g) => g.map((t) => t.text))).toEqual([
      ['Yogurt'],
      ['bianco'],
      ['intero'],
      ['pasta barilla'],
    ]);
    expect(describeRule(rule)).toBe('trova yogurt e bianco e intero e «pasta barilla»');
    expect(parseRule(ruleToExpression(rule))).toEqual(rule);
  });

  test("l'espressione, se c'è, coi gruppi", () => {
    expect(words(queryRule({ name: 'x', expression: '(a or b) c' })).all).toEqual([
      [['a'], ['b']],
      [['c']],
    ]);
    expect(words(queryRule({ name: 'pizza', expression: '  ' })).all).toEqual([[['pizza']]]);
  });
});

describe('termOf', () => {
  test('una parola o più, ripulita di quello che la sintassi userebbe', () => {
    expect(termOf(' Latte   intero ')).toEqual({
      words: ['latte', 'intero'],
      text: 'Latte intero',
    });
    expect(termOf('-soia')).toEqual({ words: ['soia'], text: 'soia' });
    expect(termOf('"(panna)"')).toEqual({ words: ['panna'], text: 'panna' });
    expect(termOf('!!')).toBeNull();
    expect(termOf('   ')).toBeNull();
  });
});

describe('ruleToExpression', () => {
  const t = (text: string) => {
    const term = termOf(text);
    if (!term) throw new Error(text);
    return term;
  };
  test.each<[ParsedRule, string]>([
    [{ all: [[t('latte')]], none: [] }, 'latte'],
    [{ all: [[t('latte')], [t('intero')]], none: [] }, 'latte intero'],
    [
      { all: [[t('spaghetti'), t('penne')], [t('Barilla')]], none: [t('integrale')] },
      '(spaghetti or penne) Barilla -integrale',
    ],
    [{ all: [[t('latte intero')]], none: [t('di capra')] }, '"latte intero" -"di capra"'],
    [{ all: [[t('or')]], none: [] }, '"or"'],
    [{ all: [], none: [t('soia')] }, '-soia'],
  ])('%j → %s', (rule, expression) => {
    expect(ruleToExpression(rule)).toBe(expression);
  });

  test.each([
    'latte',
    '(spaghetti or penne or "fusilli bucati") Barilla -integrale -"senza glutine"',
    'coca-cola "or" (Caffè or tè)',
    // Parole di prima fra virgolette, che senza cambierebbero senso.
    '"-abc" pane',
    '"a(b)"',
    '"x(y" z w',
  ])('si rilegge uguale: %s', (expression) => {
    const rule = parseRule(expression);
    expect(parseRule(ruleToExpression(rule))).toEqual(rule);
  });
});

describe('matchesRule', () => {
  test.each<[string, string, boolean]>([
    ['gelato', 'Gelato CARTE D’OR tartufo', true],
    ['gelato', 'Calzone surgelato Schär', false],
    ['gelato', 'Gelati Sammontana', false],
    ['gelat', 'Gelati Sammontana', true],
    ['caffe', 'Caffè Lavazza Qualità Rossa', true],
    ['pizza or italpizza or regina -buitoni', 'Pizza Buitoni margherita', false],
    ['pizza or italpizza or regina -buitoni', 'PIZZA 24X38 ITALPIZZA salamino', true],
    ['pizza or italpizza or regina -buitoni', 'Regina Buitoni', false],
    ['"pizza margherita"', 'Pizza Margherita Cameo', true],
    ['"pizza margherita"', 'Margherita pizza', false],
    ['pizza margherita', 'Margherita pizza', true],
    ['oreal', 'L’Oréal gel', true],
    ["l'oreal", "L'Oréal gel", true],
    ['24x38', 'PIZZA 24X38 ITALPIZZA', true],
    ['sapori&idee', 'Burro Sapori&Idee Conad', true],
    ['', 'pizza', false],
    ['-buitoni', 'pizza', false],
    ['(spaghetti or penne) barilla', 'Penne rigate Barilla', true],
    ['(spaghetti or penne) barilla', 'Penne De Cecco', false],
    ['(spaghetti or penne) barilla', 'Fusilli Barilla', false],
    ['pizza margherita or regina', 'Regina Buitoni', true],
    ['pizza margherita or regina', 'Pizza margherita Cameo', true],
    ['pizza margherita or regina', 'Pizza Cameo', false],
  ])('%j on %j is %s', (expression, name, expected) => {
    expect(matchesRule(name, parseRule(expression))).toBe(expected);
  });
});

describe('describeRule', () => {
  test.each([
    ['pizza or italpizza or regina -buitoni', 'trova pizza, italpizza o regina; esclude buitoni'],
    ['pizza margherita or regina', 'trova (pizza o regina) e (margherita o regina)'],
    [
      '(spaghetti or penne) barilla -integrale',
      'trova (spaghetti o penne) e barilla; esclude integrale',
    ],
    ['pizza margherita', 'trova pizza e margherita'],
    ['"pizza margherita" -cameo -buitoni', 'trova «pizza margherita»; esclude cameo e buitoni'],
    ['Caffè', 'trova caffè'],
    ['', 'non trova niente: aggiungi almeno una parola da cercare'],
    ['-buitoni', 'non trova niente: aggiungi almeno una parola da cercare'],
  ])('%j', (expression, text) => {
    expect(describeRule(parseRule(expression))).toBe(text);
  });
});

test('compileRules: expression or name, trimmed label, blank names dropped', () => {
  const rules = compileRules([
    { name: ' pizza ' },
    { name: 'gel', expression: 'gelat -surgel', maxPrice: 4 },
    { name: ' ' },
  ]);
  expect(rules.map((r) => [r.label, r.maxPrice])).toEqual([
    ['pizza', undefined],
    ['gel', 4],
  ]);
  const [, gel] = rules;
  expect(gel && matchesRule('Gelati Sammontana', gel.rule)).toBe(true);
  expect(gel && matchesRule('Gelato Sammontana', gel.rule)).toBe(true);
});

test('compileRules: un nome con parentesi vuole tutte le parole, come prima', () => {
  const [rule] = compileRules([{ name: 'Pasta (Barilla De Cecco)' }]);
  expect(rule && matchesRule('Pasta Barilla', rule.rule)).toBe(false);
  expect(rule && matchesRule('Pasta Barilla De Cecco', rule.rule)).toBe(true);
});

test('compileRules: a blank expression falls back to the name', () => {
  const [rule] = compileRules([{ name: 'pizza', expression: '  ' }]);
  expect(rule && matchesRule('Pizza Cameo', rule.rule)).toBe(true);
});

test('sameRuleName ignores case, accents and spacing', () => {
  expect(sameRuleName('Caffè ', 'caffe')).toBe(true);
  expect(sameRuleName('pizza  margherita', 'Pizza Margherita')).toBe(true);
  expect(sameRuleName('pizza', 'pizze')).toBe(false);
});
