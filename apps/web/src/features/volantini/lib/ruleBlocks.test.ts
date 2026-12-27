import { type ParsedRule, ruleToExpression, type Term, termOf } from '@rc/dc/model';
import { describe, expect, test } from 'vitest';

import { addAlternative, addExcluded, addGroup, replaceTerm } from './ruleBlocks.ts';

const t = (text: string): Term => {
  const term = termOf(text);
  if (!term) throw new Error(text);
  return term;
};
const text = (rule: ParsedRule) => ruleToExpression(rule);
const RISO: ParsedRule = {
  all: [[t('riso'), t('basmati')], [t('scotti')]],
  none: [t('integrale')],
};

describe('mattoncini', () => {
  test('una parola nuova è un gruppo nuovo, in fondo', () => {
    expect(text(addGroup(RISO, t('Gallo')))).toBe('(riso or basmati) scotti Gallo -integrale');
  });

  test("un'alternativa va nel suo gruppo", () => {
    expect(text(addAlternative(RISO, 1, t('gallo')))).toBe(
      '(riso or basmati) (scotti or gallo) -integrale',
    );
  });

  test('un escluso va in fondo agli esclusi', () => {
    expect(text(addExcluded(RISO, t('soia')))).toBe('(riso or basmati) scotti -integrale -soia');
  });

  test('cambiare un mattoncino lo sostituisce dove sta', () => {
    expect(text(replaceTerm(RISO, { group: 0, index: 1 }, t('carnaroli')))).toBe(
      '(riso or carnaroli) scotti -integrale',
    );
    expect(text(replaceTerm(RISO, { group: 'none', index: 0 }, t('parboiled')))).toBe(
      '(riso or basmati) scotti -parboiled',
    );
  });

  test("togliere l'ultimo mattoncino di un gruppo toglie il gruppo", () => {
    expect(text(replaceTerm(RISO, { group: 1, index: 0 }, null))).toBe(
      '(riso or basmati) -integrale',
    );
    expect(text(replaceTerm(RISO, { group: 0, index: 0 }, null))).toBe('basmati scotti -integrale');
    expect(text(replaceTerm(RISO, { group: 'none', index: 0 }, null))).toBe(
      '(riso or basmati) scotti',
    );
  });

  test('un posto che non esiste non cambia niente', () => {
    expect(replaceTerm(RISO, { group: 5, index: 0 }, null)).toEqual(RISO);
  });
});
