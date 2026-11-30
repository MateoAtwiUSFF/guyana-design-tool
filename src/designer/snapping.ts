// Snapping for the plan editor, scaled to the zoom level.
//
// Zoomed out, a finger is imprecise, so lines lock to horizontal / vertical
// over a wide angle and lengths snap to whole feet or more. Zoomed in, the
// lock narrows and the grid gets finer (down to 3 inches), so the user gets
// more control. Touch screens get wider tolerances than a mouse.
import type { Pt } from '../model/types';

const GRID_STEPS_FT = [0.25, 0.5, 1, 2, 5];

/** Grid step (feet): the finest step that is still at least this many pixels on screen. */
export const gridStepFor = (scalePxPerFt: number, coarse: boolean): number => {
  const minPx = coarse ? 16 : 10;
  return GRID_STEPS_FT.find((s) => s * scalePxPerFt >= minPx) ?? 10;
};

/** Angle (degrees) within which a line locks to horizontal or vertical. */
export const angleTolFor = (scalePxPerFt: number, coarse: boolean): number =>
  Math.max(2.5, Math.min(25, (coarse ? 520 : 320) / scalePxPerFt));

/** Distance (feet) within which a point jumps onto an existing wall corner. */
export const cornerTolFor = (scalePxPerFt: number, coarse: boolean): number => (coarse ? 22 : 14) / scalePxPerFt;

export interface SnapResult {
  p: Pt;
  /** A guide line to draw while a lock is active. */
  guide: { a: Pt; b: Pt } | null;
}

export interface SnapOptions {
  scale: number;
  coarse: boolean;
  /** Existing wall corners to snap to. */
  corners: ReadonlyArray<Pt>;
  /** The fixed end of the line being drawn or dragged. */
  anchor?: Pt | null;
  /**
   * Simple mode: every line is locked to a multiple of this angle (degrees),
   * at any zoom. Length still snaps to the grid.
   */
  angleStepDeg?: number;
}

const AXES = [
  { deg: 0, x: 1, y: 0, diag: false },
  { deg: 90, x: 0, y: 1, diag: false },
  { deg: 180, x: -1, y: 0, diag: false },
  { deg: -90, x: 0, y: -1, diag: false },
  { deg: 45, x: Math.SQRT1_2, y: Math.SQRT1_2, diag: true },
  { deg: 135, x: -Math.SQRT1_2, y: Math.SQRT1_2, diag: true },
  { deg: -45, x: Math.SQRT1_2, y: -Math.SQRT1_2, diag: true },
  { deg: -135, x: -Math.SQRT1_2, y: -Math.SQRT1_2, diag: true },
];

const angleDiff = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};

export const snapPoint = (raw: Pt, o: SnapOptions): SnapResult => {
  const cornerTol = cornerTolFor(o.scale, o.coarse);
  const step = gridStepFor(o.scale, o.coarse);
  const g = (v: number) => Math.round(v / step) * step;

  // 1. Existing corners win.
  let best: Pt | null = null;
  let bestD = cornerTol;
  for (const q of o.corners) {
    const d = Math.hypot(q.x - raw.x, q.y - raw.y);
    if (d < bestD) { best = q; bestD = d; }
  }
  if (best && !(o.anchor && o.angleStepDeg)) return { p: { ...best }, guide: null };

  const a = o.anchor;
  // 2a. Simple mode: always lock to the nearest angle step (e.g. 15°).
  if (a && o.angleStepDeg) {
    const dx = raw.x - a.x, dy = raw.y - a.y;
    if (Math.hypot(dx, dy) > 0.05) {
      const stepRad = (o.angleStepDeg * Math.PI) / 180;
      const ang = Math.round(Math.atan2(dy, dx) / stepRad) * stepRad;
      const u = { x: Math.cos(ang), y: Math.sin(ang) };
      // Clean up floating point so 90° is exactly vertical.
      if (Math.abs(u.x) < 1e-9) u.x = 0;
      if (Math.abs(u.y) < 1e-9) u.y = 0;
      const along = Math.max(0, dx * u.x + dy * u.y);
      let L = g(along);
      // Finish exactly on an existing corner that lies on the locked line.
      let onCorner: Pt | null = null;
      for (const q of o.corners) {
        const t = (q.x - a.x) * u.x + (q.y - a.y) * u.y;
        const off = Math.abs((q.x - a.x) * u.y - (q.y - a.y) * u.x);
        if (t > 0.05 && off < 0.05 && Math.abs(t - along) < cornerTol) { L = t; onCorner = q; break; }
      }
      const p = onCorner ? { ...onCorner } : { x: a.x + u.x * L, y: a.y + u.y * L };
      // Straight lines also line up with corners across the room.
      if (!onCorner && (u.x === 0 || u.y === 0)) {
        for (const q of o.corners) {
          if (u.y === 0 && Math.abs(q.x - p.x) < cornerTol) { p.x = q.x; break; }
          if (u.x === 0 && Math.abs(q.y - p.y) < cornerTol) { p.y = q.y; break; }
        }
      }
      const far = Math.max(L, 1) * 4 + 40;
      return { p, guide: { a: { x: a.x - u.x * far, y: a.y - u.y * far }, b: { x: a.x + u.x * far, y: a.y + u.y * far } } };
    }
  }

  // 2. Lock the line to horizontal / vertical (or, more narrowly, 45°).
  if (a) {
    const dx = raw.x - a.x, dy = raw.y - a.y;
    const len = Math.hypot(dx, dy);
    if (len > 0.3) {
      const tol = angleTolFor(o.scale, o.coarse);
      const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
      let axis: (typeof AXES)[number] | null = null;
      let axisD = Infinity;
      for (const ax of AXES) {
        const d = angleDiff(ang, ax.deg);
        if (d <= (ax.diag ? tol * 0.4 : tol) && d < axisD) { axis = ax; axisD = d; }
      }
      if (axis) {
        // Length snaps to the grid step along the locked line.
        const along = Math.max(0, dx * axis.x + dy * axis.y);
        const L = axis.diag ? along : g(along);
        const p = { x: a.x + axis.x * L, y: a.y + axis.y * L };
        // Line up with another corner across the room (helps close shapes).
        let alignedWith: Pt | null = null;
        if (!axis.diag) {
          for (const q of o.corners) {
            if (axis.x !== 0 && Math.abs(q.x - p.x) < cornerTol) { p.x = q.x; alignedWith = q; break; }
            if (axis.y !== 0 && Math.abs(q.y - p.y) < cornerTol) { p.y = q.y; alignedWith = q; break; }
          }
        }
        const far = Math.max(L, 1) * 4 + 40;
        return {
          p,
          guide: alignedWith ? { a: alignedWith, b: p } : { a: { x: a.x - axis.x * far, y: a.y - axis.y * far }, b: { x: a.x + axis.x * far, y: a.y + axis.y * far } },
        };
      }
    }
  }

  // 3. Free point: snap to the grid, and line up with corners in x or y.
  const p = { x: g(raw.x), y: g(raw.y) };
  let guide: SnapResult['guide'] = null;
  for (const q of o.corners) {
    if (Math.abs(q.x - raw.x) < cornerTol) { p.x = q.x; guide = { a: q, b: p }; }
    if (Math.abs(q.y - raw.y) < cornerTol) { p.y = q.y; guide = { a: q, b: p }; }
  }
  return { p, guide };
};
