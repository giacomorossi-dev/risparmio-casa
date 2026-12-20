import { describe, expect, test } from 'vitest';
import {
  compileRules,
  describeRule,
  matchesRule,
  type ParsedRule,
  parseRule,
  sameRuleName,
} from './rules.ts';

const words = (r: ParsedRule) => ({
  any: r.any.map((alt) => alt.map((t) => t.words)),
  none: r.none.map((t) => t.words),
});

describe('parseRule', () => {
  test.each<[string, string[][][], string[][]]>([
    ['pizza', [[['pizza']]], []],
    ['pizza margherita or regina', [[['pizza'], ['margherita']], [['regina']]], []],
    ['pizza OR regina', [[['pizza']], [['regina']]], []],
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
  ])('%j', (input, any, none) => {
    expect(words(parseRule(input))).toEqual({ any, none });
  });

  test('keeps the text as typed, for the description', () => {
    expect(parseRule('Caffè -"Gran Crema"')).toEqual({
      any: [[{ words: ['caffe'], text: 'Caffè' }]],
      none: [{ words: ['gran', 'crema'], text: 'Gran Crema' }],
    });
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
  ])('%j on %j is %s', (expression, name, expected) => {
    expect(matchesRule(name, parseRule(expression))).toBe(expected);
  });
});

describe('describeRule', () => {
  test.each([
    ['pizza or italpizza or regina -buitoni', 'trova pizza, italpizza o regina; esclude buitoni'],
    ['pizza margherita or regina', 'trova pizza e margherita oppure regina'],
    ['"pizza margherita" -cameo -buitoni', 'trova «pizza margherita»; esclude cameo e buitoni'],
    ['Caffè', 'trova caffè'],
    ['', 'non trova niente: scrivi almeno una parola da cercare'],
    ['-buitoni', 'non trova niente: scrivi almeno una parola da cercare'],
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

test('compileRules: a blank expression falls back to the name', () => {
  const [rule] = compileRules([{ name: 'pizza', expression: '  ' }]);
  expect(rule && matchesRule('Pizza Cameo', rule.rule)).toBe(true);
});

test('sameRuleName ignores case, accents and spacing', () => {
  expect(sameRuleName('Caffè ', 'caffe')).toBe(true);
  expect(sameRuleName('pizza  margherita', 'Pizza Margherita')).toBe(true);
  expect(sameRuleName('pizza', 'pizze')).toBe(false);
});
