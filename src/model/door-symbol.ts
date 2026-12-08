// The architectural door symbol on a plan, shared by the 2D editor and the
// PDF drawings: each leaf is drawn open at 90° as a solid bar, with a thin
// arc from its tip back to where it closes. A double door has two half-width
// leaves meeting in the middle; a sliding door shows two overlapping panels
// in the wall.
import type { Opening, Pt, Wall } from './types';

/** Door leaf thickness on the plan, feet (about 2 in, drawn solid). */
export const LEAF_FT = 0.17;

export interface DoorLeaf {
  hinge: Pt;
  /** The open leaf's free end. */
  tip: Pt;
  /** Where the leaf's free end sits when closed. */
  closed: Pt;
  radius: number;
  /** The open leaf as a rectangle. */
  leaf: Pt[];
}

export interface DoorSymbol {
  leaves: DoorLeaf[];
  /** Sliding doors: the two panels, as rectangles inside the wall. */
  panels: Pt[][];
}

/**
 * @param wallThickFt  drawn thickness of the wall (for sliding panels)
 * The door opens to the wall's left-hand side unless `o.swingFlip`; a single
 * door hinges at the end nearer wall end `a` unless `o.hingeFlip`.
 */
export const doorSymbol = (wall: Wall, o: Opening, wallThickFt: number): DoorSymbol => {
  const swing = o.swingFlip ? -1 : 1;
  const L = Math.hypot(wall.b.x - wall.a.x, wall.b.y - wall.a.y) || 1;
  const u = { x: (wall.b.x - wall.a.x) / L, y: (wall.b.y - wall.a.y) / L };
  const n = { x: -u.y * swing, y: u.x * swing };
  const at = (s: number, off = 0): Pt => ({ x: wall.a.x + u.x * s + n.x * off, y: wall.a.y + u.y * s + n.y * off });
  const s0 = o.offsetFt - o.widthFt / 2, s1 = o.offsetFt + o.widthFt / 2;

  if (o.style === 'sliding') {
    const half = o.widthFt / 2;
    const th = Math.min(LEAF_FT, wallThickFt / 3);
    const panel = (from: number, to: number, off: number): Pt[] => [at(from, off - th / 2), at(to, off - th / 2), at(to, off + th / 2), at(from, off + th / 2)];
    // Two panels, each a little over half the width so they overlap.
    return { leaves: [], panels: [panel(s0, s0 + half + 0.25, -th * 0.6), panel(s1 - half - 0.25, s1, th * 0.6)] };
  }

  const leafAt = (hingeS: number, dir: 1 | -1, len: number): DoorLeaf => {
    const hinge = at(hingeS, wallThickFt / 2);
    const tip = { x: hinge.x + n.x * len, y: hinge.y + n.y * len };
    const closed = { x: hinge.x + u.x * dir * len, y: hinge.y + u.y * dir * len };
    const side = { x: u.x * dir * LEAF_FT, y: u.y * dir * LEAF_FT };
    return {
      hinge, tip, closed, radius: len,
      leaf: [hinge, tip, { x: tip.x + side.x, y: tip.y + side.y }, { x: hinge.x + side.x, y: hinge.y + side.y }],
    };
  };
  if (o.style === 'double') {
    const half = o.widthFt / 2;
    return { leaves: [leafAt(s0, 1, half), leafAt(s1, -1, half)], panels: [] };
  }
  return { leaves: [o.hingeFlip ? leafAt(s1, -1, o.widthFt) : leafAt(s0, 1, o.widthFt)], panels: [] };
};

/** SVG path for a leaf's swing arc, from the open tip to the closed position. */
export const swingArcPath = (l: DoorLeaf): string => {
  const ax = l.tip.x - l.hinge.x, ay = l.tip.y - l.hinge.y;
  const bx = l.closed.x - l.hinge.x, by = l.closed.y - l.hinge.y;
  const sweep = ax * by - ay * bx > 0 ? 1 : 0;
  return `M ${l.tip.x} ${l.tip.y} A ${l.radius} ${l.radius} 0 0 ${sweep} ${l.closed.x} ${l.closed.y}`;
};
