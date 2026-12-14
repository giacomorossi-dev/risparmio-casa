import { CATEGORIES, type Category, type SearchResult } from '@rc/dc/model';
import { describe, expect, test } from 'vitest';
import { failed, finished, IDLE, started } from './search.ts';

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
