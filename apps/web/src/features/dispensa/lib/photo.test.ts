import { describe, expect, it } from 'vitest';

import { fitWithin, initialDraft, photoChange } from './photo.ts';

describe('fitWithin', () => {
  it('rimpicciolisce il lato lungo a 800 tenendo le proporzioni', () => {
    expect(fitWithin(1600, 1200)).toEqual({ width: 800, height: 600 });
    expect(fitWithin(1200, 1600)).toEqual({ width: 600, height: 800 });
    expect(fitWithin(4032, 3024)).toEqual({ width: 800, height: 600 });
  });
  it('non ingrandisce le foto piccole', () => {
    expect(fitWithin(640, 480)).toEqual({ width: 640, height: 480 });
  });
  it('arrotonda e non scende sotto 1', () => {
    expect(fitWithin(1000, 333)).toEqual({ width: 800, height: 266 });
    expect(fitWithin(8000, 2)).toEqual({ width: 800, height: 1 });
  });
});

describe('photoChange', () => {
  const blob = new Blob(['x'], { type: 'image/webp' });
  it('una foto nuova si manda, sia che ci fosse sia che no', () => {
    expect(photoChange({ kind: 'new', blob, src: 'blob:1' }, false)).toBe(blob);
    expect(photoChange({ kind: 'new', blob, src: 'blob:1' }, true)).toBe(blob);
  });
  it('togliere una foto che c’era la cancella', () => {
    expect(photoChange({ kind: 'none' }, true)).toBeNull();
  });
  it('niente da fare se non è cambiata', () => {
    expect(photoChange({ kind: 'saved', src: '/x' }, true)).toBeUndefined();
    expect(photoChange({ kind: 'none' }, false)).toBeUndefined();
  });
});

describe('initialDraft', () => {
  it('parte dalla foto salvata o da nessuna', () => {
    expect(initialDraft('/x')).toEqual({ kind: 'saved', src: '/x' });
    expect(initialDraft(null)).toEqual({ kind: 'none' });
  });
});
