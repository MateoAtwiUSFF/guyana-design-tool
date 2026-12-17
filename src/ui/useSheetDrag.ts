// Drag-to-resize for bottom sheets on phones. A grab bar at the top of the
// sheet is dragged up or down; on release the sheet settles at the nearest
// snap height. A tap on the bar steps to the next height. Dragging below the
// lowest height calls onClose when one is given.
import { useEffect, useRef, useState, type PointerEvent } from 'react';

const PHONE = '(max-width: 899px)';

export function useIsPhone(): boolean {
  const [phone, setPhone] = useState(() => typeof window !== 'undefined' && window.matchMedia(PHONE).matches);
  useEffect(() => {
    const m = window.matchMedia(PHONE);
    const on = () => setPhone(m.matches);
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return phone;
}

/** Snap heights in px, worked out from the window height (smallest first). */
export type Snaps = (viewportHeight: number) => number[];

export function useSheetDrag(snaps: Snaps, startIndex: number, onClose?: () => void) {
  const [index, setIndex] = useState(startIndex);
  const [dragPx, setDragPx] = useState<number | null>(null);
  const [vh, setVh] = useState(() => (typeof window !== 'undefined' ? window.innerHeight : 800));
  const start = useRef<{ y: number; h: number; moved: boolean } | null>(null);

  useEffect(() => {
    const on = () => setVh(window.innerHeight);
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);

  const list = snaps(vh);
  const settled = list[Math.min(index, list.length - 1)];
  const height = dragPx ?? settled;

  const down = (e: PointerEvent<HTMLElement>) => {
    start.current = { y: e.clientY, h: height, moved: false };
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    const s = start.current;
    if (!s) return;
    const dy = e.clientY - s.y;
    if (Math.abs(dy) > 4) s.moved = true;
    if (!s.moved) return;
    setDragPx(Math.max(24, Math.min(vh * 0.94, s.h - dy)));
  };
  const up = () => {
    const s = start.current;
    start.current = null;
    if (!s) return;
    if (!s.moved) {
      // A tap steps through the heights.
      setIndex((i) => (Math.min(i, list.length - 1) + 1) % list.length);
      setDragPx(null);
      return;
    }
    const h = dragPx ?? s.h;
    setDragPx(null);
    if (onClose && h < list[0] - 60) {
      onClose();
      return;
    }
    let best = 0;
    list.forEach((v, i) => { if (Math.abs(v - h) < Math.abs(list[best] - h)) best = i; });
    setIndex(best);
  };

  return {
    height,
    dragging: dragPx !== null,
    /** True when the sheet sits at its lowest height. */
    collapsed: dragPx === null && Math.min(index, list.length - 1) === 0,
    handleProps: {
      onPointerDown: down,
      onPointerMove: move,
      onPointerUp: up,
      onPointerCancel: up,
    },
  };
}
