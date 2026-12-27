// Dove sta la finestra Utilità: sempre dentro lo schermo, spostabile con le frecce,
// ricordata nel browser.

export interface Point {
  x: number;
  y: number;
}

export interface Size {
  width: number;
  height: number;
}

/** Distanza minima dai bordi dello schermo. */
const MARGIN = 8;
/** La prima volta: sotto l'intestazione, a 16 px dal bordo destro. */
const START = { top: 80, right: 16 };
const STEP = 16;
const BIG_STEP = 64;

/** La posizione dentro lo schermo; se la finestra è più grande, in alto a sinistra. */
export function clampPosition(p: Point, size: Size, viewport: Size): Point {
  const maxX = Math.max(MARGIN, viewport.width - size.width - MARGIN);
  const maxY = Math.max(MARGIN, viewport.height - size.height - MARGIN);
  return {
    x: Math.round(Math.min(Math.max(p.x, MARGIN), maxX)),
    y: Math.round(Math.min(Math.max(p.y, MARGIN), maxY)),
  };
}

export function startPosition(size: Size, viewport: Size): Point {
  return clampPosition(
    { x: viewport.width - size.width - START.right, y: START.top },
    size,
    viewport,
  );
}

const ARROWS: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

/** Lo spostamento di una freccia (con Maiusc più lungo); null per gli altri tasti. */
export function nudge(p: Point, key: string, big: boolean): Point | null {
  const arrow = ARROWS[key];
  if (!arrow) return null;
  const step = big ? BIG_STEP : STEP;
  return { x: p.x + arrow.x * step, y: p.y + arrow.y * step };
}

export function readPosition(raw: string | null): Point | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
    const { x, y } = value as Record<string, unknown>;
    return typeof x === 'number' && typeof y === 'number' ? { x, y } : null;
  } catch {
    return null;
  }
}
