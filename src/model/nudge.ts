// Move the selected thing by a small step (the arrow buttons in the
// inspector). Doors and windows slide along their wall.
import { concreteOf } from './concrete-edit';
import { wallLength } from './geometry';
import type { Design } from './types';

export type Nudgeable =
  | { kind: 'furniture' | 'porch' | 'carport' | 'stair' | 'opening'; id: string }
  | { kind: 'concrete'; item: 'column' | 'beam' | 'slab' | 'footing' | 'turndown'; id: string };

const NUDGEABLE = new Set(['furniture', 'porch', 'carport', 'stair', 'opening', 'concrete']);

export const canNudge = (sel: { kind: string } | null): sel is Nudgeable => !!sel && NUDGEABLE.has(sel.kind);

const round = (v: number) => Math.round(v * 1000) / 1000;

/** Move by (dx, dy) feet; y grows downward on the plan. Openings use dx only. */
export function nudgeSelection(d: Design, storyIndex: number, sel: Nudgeable, dx: number, dy: number): void {
  const st = d.stories[storyIndex];
  if (!st) return;
  const shift = (o: { x: number; y: number } | undefined) => { if (o) { o.x = round(o.x + dx); o.y = round(o.y + dy); } };
  switch (sel.kind) {
    case 'furniture': return shift(st.furniture.find((x) => x.id === sel.id));
    case 'porch': return shift(st.porches?.find((x) => x.id === sel.id));
    case 'carport': return shift(d.carports?.find((x) => x.id === sel.id));
    case 'stair': return shift(d.stairs?.find((x) => x.id === sel.id));
    case 'opening': {
      const o = st.openings.find((x) => x.id === sel.id);
      const w = o && st.walls.find((x) => x.id === o.wallId);
      if (!o || !w) return;
      const L = wallLength(w);
      o.offsetFt = round(Math.max(o.widthFt / 2, Math.min(L - o.widthFt / 2, o.offsetFt + dx)));
      return;
    }
    case 'concrete': {
      const c = concreteOf(d);
      if (sel.item === 'column') return shift(c.columns.find((x) => x.id === sel.id));
      if (sel.item === 'footing') return shift(c.footings.find((x) => x.id === sel.id));
      if (sel.item === 'slab') {
        const s = c.slabs.find((x) => x.id === sel.id);
        if (s) s.pts = s.pts.map((q) => ({ x: round(q.x + dx), y: round(q.y + dy) }));
        return;
      }
      const seg = sel.item === 'beam' ? c.beams.find((x) => x.id === sel.id) : c.turndowns.find((x) => x.id === sel.id);
      if (seg) { seg.a = { x: round(seg.a.x + dx), y: round(seg.a.y + dy) }; seg.b = { x: round(seg.b.x + dx), y: round(seg.b.y + dy) }; }
      return;
    }
  }
}
