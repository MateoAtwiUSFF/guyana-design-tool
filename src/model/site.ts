// The land (lot) the house sits on, for the site plan. Until the user draws
// their own boundary (advanced mode), a rectangle is made around the
// building with typical setbacks, and it follows the house as it changes.
import { boundsOf, type Bounds, dist, footprintArea, pointInPolygon, polygonArea, storyBounds } from './geometry';
import { stairGeometry } from './levels';
import type { Design, PlanSide, Pt } from './types';

/** Clearance from the building to the automatic boundary, feet. Front = bottom of the plan. */
export const AUTO_SETBACKS: Record<PlanSide, number> = { front: 20, back: 15, left: 10, right: 10 };

/** Everything built on the ground: walls of every floor, galleries, carports and stairs. */
export const buildingBounds = (design: Design): Bounds | null => {
  const pts: Pt[] = [];
  for (const st of design.stories) {
    const b = storyBounds(st);
    if (b) pts.push({ x: b.minX, y: b.minY }, { x: b.maxX, y: b.maxY });
    for (const p of st.porches ?? []) pts.push({ x: p.x, y: p.y }, { x: p.x + p.w, y: p.y + p.h });
  }
  for (const c of design.carports ?? []) pts.push({ x: c.x, y: c.y }, { x: c.x + c.w, y: c.y + c.h });
  for (const s of design.stairs ?? []) {
    const r = stairGeometry(design, s).rect;
    pts.push({ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y + r.h });
  }
  return boundsOf(pts);
};

/** The automatic lot: the building plus the setbacks, rounded out to whole 5 ft. */
export const autoBoundary = (design: Design): Pt[] => {
  const b = buildingBounds(design) ?? { minX: 0, minY: 0, maxX: 30, maxY: 24, width: 30, depth: 24 };
  const down = (v: number) => Math.floor(v / 5) * 5, up = (v: number) => Math.ceil(v / 5) * 5;
  const x0 = down(b.minX - AUTO_SETBACKS.left), x1 = up(b.maxX + AUTO_SETBACKS.right);
  const y0 = down(b.minY - AUTO_SETBACKS.back), y1 = up(b.maxY + AUTO_SETBACKS.front);
  return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
};

/** True while the boundary is the automatic one. */
export const isAutoSite = (design: Design): boolean => !design.site || design.site.boundary.length < 3;

/** The lot corners in order: the user's boundary, else the automatic one. */
export const siteBoundary = (design: Design): Pt[] => (isAutoSite(design) ? autoBoundary(design) : design.site!.boundary);

/** Each side of the lot: its two corners and length in feet. */
export const boundaryEdges = (pts: ReadonlyArray<Pt>) =>
  pts.map((a, i) => {
    const b = pts[(i + 1) % pts.length]!;
    return { a, b, length: dist(a, b) };
  });

const OUT: Record<PlanSide, Pt> = { front: { x: 0, y: 1 }, back: { x: 0, y: -1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };

/** Distance along `dir` from `p` to the nearest boundary side, or null if none is hit. */
const rayToBoundary = (p: Pt, dir: Pt, pts: ReadonlyArray<Pt>): number | null => {
  let best: number | null = null;
  for (const { a, b } of boundaryEdges(pts)) {
    const ex = b.x - a.x, ey = b.y - a.y;
    const den = dir.x * ey - dir.y * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((a.x - p.x) * ey - (a.y - p.y) * ex) / den; // along the ray
    const s = ((a.x - p.x) * dir.y - (a.y - p.y) * dir.x) / den; // along the side
    if (t >= -1e-6 && s >= -1e-6 && s <= 1 + 1e-6 && (best === null || t < best)) best = t;
  }
  return best;
};

export interface Setback {
  side: PlanSide;
  /** Shortest clear distance from that face of the building to the boundary, feet. */
  ft: number;
  /** Where to draw it: from the building to the boundary. */
  from: Pt;
  to: Pt;
}

/**
 * How far each face of the building is from the lot line, measured straight
 * out from the building (the smallest of several points along the face).
 */
export const setbacks = (design: Design, pts: ReadonlyArray<Pt> = siteBoundary(design)): Setback[] => {
  const b = buildingBounds(design);
  if (!b || pts.length < 3) return [];
  const out: Setback[] = [];
  for (const side of ['front', 'back', 'left', 'right'] as PlanSide[]) {
    const d = OUT[side];
    const along = (f: number): Pt =>
      side === 'front' ? { x: b.minX + f * b.width, y: b.maxY }
        : side === 'back' ? { x: b.minX + f * b.width, y: b.minY }
          : side === 'left' ? { x: b.minX, y: b.minY + f * b.depth }
            : { x: b.maxX, y: b.minY + f * b.depth };
    let best: Setback | null = null;
    for (const f of [0, 0.25, 0.5, 0.75, 1]) {
      const p = along(f);
      const t = rayToBoundary(p, d, pts);
      if (t === null) continue;
      if (!best || t < best.ft) best = { side, ft: t, from: p, to: { x: p.x + d.x * t, y: p.y + d.y * t } };
    }
    if (best) out.push(best);
  }
  return out;
};

/** True when part of the building is outside the boundary. */
export const buildingOutsideLot = (design: Design, pts: ReadonlyArray<Pt> = siteBoundary(design)): boolean => {
  const b = buildingBounds(design);
  if (!b || pts.length < 3) return false;
  return [{ x: b.minX, y: b.minY }, { x: b.maxX, y: b.minY }, { x: b.maxX, y: b.maxY }, { x: b.minX, y: b.maxY }].some((p) => !pointInPolygon(p, pts));
};

/** Lot area, ground covered (house, galleries, carports) and site coverage. */
export const siteStats = (design: Design, pts: ReadonlyArray<Pt> = siteBoundary(design)) => {
  const lotSqft = pts.length >= 3 ? polygonArea(pts) : 0;
  const ground = design.stories[0];
  const covered =
    (ground ? footprintArea(ground) : 0) +
    (ground?.porches ?? []).reduce((s, p) => s + p.w * p.h, 0) +
    (design.carports ?? []).reduce((s, c) => s + c.w * c.h, 0);
  return { lotSqft, lotAcres: lotSqft / 43560, coveredSqft: covered, coverage: lotSqft > 0 ? covered / lotSqft : 0 };
};
