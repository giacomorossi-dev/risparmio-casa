import { CATEGORIES, type Category, type SearchResult } from '@rc/dc/model';
import { describe, expect, test } from 'vitest';
import { failed, finished, IDLE, shouldRepeat, started } from './search.ts';

const answer: SearchResult = {
  flyers: [{ name: 'Conad', imageUrl: '', category: CATEGORIES[0] as Category, products: [] }],
  notDownloaded: 2,
};

describe('search state', () => {
  test('a new search starts empty, whatever was there before', () => {
    const before = finished(answer);
    expect(started(before, false)).toEqual({ ...IDLE, phase: 'running' });
  });

  test('a repeated search keeps the results on screen while it runs', () => {
    const before = finished(answer);
    expect(started(before, true)).toEqual({ ...before, phase: 'running' });
  });

  test('the answer becomes the state', () => {
    expect(finished(answer)).toEqual({
      phase: 'done',
      flyers: answer.flyers,
      notDownloaded: 2,
      error: null,
    });
  });

  test('a failure carries its reason and keeps the previous results', () => {
    const state = failed(finished(answer), 'il server ha risposto 500');
    expect(state).toMatchObject({
      phase: 'failed',
      error: 'il server ha risposto 500',
      flyers: answer.flyers,
    });
    expect(started(state, true).error).toBeNull();
  });
});

describe('shouldRepeat', () => {
  test('never before a search has started (first load)', () => {
    expect(shouldRepeat('idle', null, 'a')).toBe(false);
    expect(shouldRepeat('done', null, 'a')).toBe(false);
  });

  test('not when the downloaded flyers are the ones the search started with', () => {
    expect(shouldRepeat('done', 'a', 'a')).toBe(false);
  });

  test('a change while the search runs repeats once it is done', () => {
    expect(shouldRepeat('running', 'a', 'a,b')).toBe(false);
    expect(shouldRepeat('done', 'a', 'a,b')).toBe(true);
  });

  test('a failed search does not repeat by itself', () => {
    expect(shouldRepeat('failed', 'a', 'a,b')).toBe(false);
  });

  test('flyers not known (null) never repeat', () => {
    expect(shouldRepeat('done', 'a', null)).toBe(false);
  });
});
