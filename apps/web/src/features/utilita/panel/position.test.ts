import { describe, expect, it } from 'vitest';
import { clampPosition, nudge, readPosition, startPosition } from './position.ts';

const viewport = { width: 1280, height: 720 };
const size = { width: 352, height: 500 };

describe('clampPosition', () => {
  it('dentro lo schermo resta dov’è', () => {
    expect(clampPosition({ x: 100, y: 100 }, size, viewport)).toEqual({ x: 100, y: 100 });
  });
  it('fuori dallo schermo torna dentro, a 8 px dal bordo', () => {
    expect(clampPosition({ x: -50, y: -10 }, size, viewport)).toEqual({ x: 8, y: 8 });
    expect(clampPosition({ x: 2000, y: 2000 }, size, viewport)).toEqual({ x: 920, y: 212 });
  });
  it('più grande dello schermo: in alto a sinistra', () => {
    expect(
      clampPosition({ x: 50, y: 50 }, { width: 400, height: 900 }, { width: 390, height: 844 }),
    ).toEqual({
      x: 8,
      y: 8,
    });
  });
  it('arrotonda ai pixel', () => {
    expect(clampPosition({ x: 10.6, y: 20.2 }, size, viewport)).toEqual({ x: 11, y: 20 });
  });
});

describe('startPosition', () => {
  it('in alto a destra, sotto l’intestazione', () => {
    expect(startPosition(size, viewport)).toEqual({ x: 912, y: 80 });
  });
  it('sul telefono resta dentro', () => {
    expect(startPosition({ width: 352, height: 590 }, { width: 390, height: 844 })).toEqual({
      x: 22,
      y: 80,
    });
  });
});

describe('nudge', () => {
  it('frecce: 16 px, con Maiusc 64', () => {
    expect(nudge({ x: 100, y: 100 }, 'ArrowLeft', false)).toEqual({ x: 84, y: 100 });
    expect(nudge({ x: 100, y: 100 }, 'ArrowRight', false)).toEqual({ x: 116, y: 100 });
    expect(nudge({ x: 100, y: 100 }, 'ArrowUp', true)).toEqual({ x: 100, y: 36 });
    expect(nudge({ x: 100, y: 100 }, 'ArrowDown', true)).toEqual({ x: 100, y: 164 });
  });
  it('altri tasti: niente', () => {
    expect(nudge({ x: 100, y: 100 }, 'Enter', false)).toBeNull();
  });
});

describe('readPosition', () => {
  it('legge la posizione salvata', () => {
    expect(readPosition('{"x":10,"y":20}')).toEqual({ x: 10, y: 20 });
  });
  it('niente o rovinata → null', () => {
    expect(readPosition(null)).toBeNull();
    expect(readPosition('boh')).toBeNull();
    expect(readPosition('{"x":"a","y":1}')).toBeNull();
    expect(readPosition('[1,2]')).toBeNull();
  });
});
