import {
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

import { clampPosition, nudge, type Point, readPosition, startPosition } from './position.ts';

// Una finestra che galleggia sullo schermo: la si trascina per la barra del titolo
// (mouse o dito), le frecce la spostano, resta sempre dentro lo schermo e la posizione
// si ricorda nel browser.

const STORAGE_KEY = 'utilita:panel';

const viewport = () => ({
  width: document.documentElement.clientWidth,
  height: document.documentElement.clientHeight,
});

function sizeOf(el: HTMLElement | null) {
  const rect = el?.getBoundingClientRect();
  return { width: rect?.width ?? 0, height: rect?.height ?? 0 };
}

function stored(): Point | null {
  try {
    return readPosition(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

function save(p: Point) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
  } catch {
    /* storage non disponibile */
  }
}

const same = (a: Point | null, b: Point) => a !== null && a.x === b.x && a.y === b.y;

export function useFloating(ref: RefObject<HTMLElement | null>, active: boolean) {
  const [position, setPosition] = useState<Point | null>(null);
  const [dragging, setDragging] = useState(false);
  /** Dove si è preso la finestra, rispetto al suo angolo. */
  const grab = useRef<Point | null>(null);

  const keepInside = useCallback(
    (p: Point) => clampPosition(p, sizeOf(ref.current), viewport()),
    [ref],
  );
  const place = useCallback(
    (p: Point) => setPosition((current) => (same(current, p) ? current : p)),
    [],
  );

  // Aprendola: dove era, se no dove la si era lasciata l'ultima volta, se no in alto a destra.
  useLayoutEffect(() => {
    if (!active) return;
    setPosition((p) => keepInside(p ?? stored() ?? startPosition(sizeOf(ref.current), viewport())));
  }, [active, keepInside, ref]);

  // Lo schermo o la finestra cambiano misura (si riduce, si apre un'utilità più alta):
  // resta dentro.
  useEffect(() => {
    if (!active) return;
    const refit = () =>
      setPosition((p) => (p === null ? p : same(p, keepInside(p)) ? p : keepInside(p)));
    window.addEventListener('resize', refit);
    const observer = new ResizeObserver(refit);
    if (ref.current) observer.observe(ref.current);
    return () => {
      window.removeEventListener('resize', refit);
      observer.disconnect();
    };
  }, [active, keepInside, ref]);

  useEffect(() => {
    if (position && !dragging) save(position);
  }, [position, dragging]);

  const handlers = {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      // I pulsanti della barra (Riduci, Chiudi) si premono, non trascinano.
      if (e.button !== 0 || !position || (e.target as Element).closest('[data-no-drag]')) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      grab.current = { x: e.clientX - position.x, y: e.clientY - position.y };
      setDragging(true);
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const at = grab.current;
      if (at) place(keepInside({ x: e.clientX - at.x, y: e.clientY - at.y }));
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => end(e),
    onPointerCancel: (e: PointerEvent<HTMLElement>) => end(e),
  };

  function end(e: PointerEvent<HTMLElement>) {
    if (!grab.current) return;
    grab.current = null;
    setDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId))
      e.currentTarget.releasePointerCapture(e.pointerId);
  }

  /** Sulla maniglia: le frecce la spostano. */
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const next = position && nudge(position, e.key, e.shiftKey);
    if (!next) return;
    e.preventDefault();
    place(keepInside(next));
  };

  return { position, dragging, handlers, onKeyDown };
}
