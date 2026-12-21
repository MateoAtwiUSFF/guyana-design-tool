// Plan geometry in feet.
import type { Opening, Pt, Room, Story, Wall } from './types';

export const EPS = 0.05; // feet; points closer than this are the same point

export const dist = (a: Pt, b: Pt): number => Math.hypot(b.x - a.x, b.y - a.y);
export const wallLength = (w: Wall): number => dist(w.a, w.b);

/** Knee walls: inside walls built lower than the floor's walls. */
export const KNEE_DEFAULT_FT = 3.5;
export const KNEE_MIN_FT = 1;
export const isKneeWall = (w: Wall, fullFt: number): boolean => !w.exterior && w.heightFt != null && w.heightFt < fullFt - 0.01;
/** The wall's built height: its own for a knee wall, else the floor's. */
export const wallHeightOf = (w: Wall, fullFt: number): number =>
  isKneeWall(w, fullFt) ? Math.max(KNEE_MIN_FT, w.heightFt!) : fullFt;
export const samePt = (a: Pt, b: Pt): boolean => dist(a, b) < EPS;

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  width: number;
  depth: number;
}

export const boundsOf = (pts: ReadonlyArray<Pt>): Bounds | null => {
  if (pts.length === 0) return null;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of pts) {
    minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, depth: maxY - minY };
};

export const exteriorWalls = (story: Story): Wall[] => story.walls.filter((w) => w.exterior);

export const storyBounds = (story: Story): Bounds | null => {
  const walls = exteriorWalls(story).length ? exteriorWalls(story) : story.walls;
  return boundsOf(walls.flatMap((w) => [w.a, w.b]));
};

/**
 * The closed outline formed by the exterior walls, as a polygon, or null
 * when the exterior walls do not form exactly one closed loop.
 */
export const outlinePolygon = (story: Story): Pt[] | null => {
  const walls = exteriorWalls(story);
  if (walls.length < 3) return null;
  const remaining = [...walls];
  const first = remaining.shift()!;
  const poly: Pt[] = [first.a];
  let cursor = first.b;
  while (remaining.length) {
    const i = remaining.findIndex((w) => samePt(w.a, cursor) || samePt(w.b, cursor));
    if (i < 0) return null;
    const w = remaining.splice(i, 1)[0]!;
    poly.push(cursor);
    cursor = samePt(w.a, cursor) ? w.b : w.a;
  }
  return samePt(cursor, poly[0]!) ? poly : null;
};

export const polygonArea = (poly: ReadonlyArray<Pt>): number => {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i]!, q = poly[(i + 1) % poly.length]!;
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
};

/** Floor area of a story: the outline polygon, else the bounding box. */
export const footprintArea = (story: Story): number => {
  const poly = outlinePolygon(story);
  if (poly) return polygonArea(poly);
  const b = storyBounds(story);
  return b ? b.width * b.depth : 0;
};

export const exteriorPerimeter = (story: Story): number =>
  exteriorWalls(story).reduce((s, w) => s + wallLength(w), 0);

/** The shorter plan side: what floor joists and trusses must span. */
export const spanOf = (story: Story): number => {
  const b = storyBounds(story);
  return b ? Math.min(b.width, b.depth) : 0;
};

const pointOnSegmentInterior = (p: Pt, w: Wall): boolean => {
  const len = wallLength(w);
  if (len < EPS) return false;
  const t = ((p.x - w.a.x) * (w.b.x - w.a.x) + (p.y - w.a.y) * (w.b.y - w.a.y)) / (len * len);
  if (t * len < EPS || (1 - t) * len < EPS) return false;
  const proj = { x: w.a.x + t * (w.b.x - w.a.x), y: w.a.y + t * (w.b.y - w.a.y) };
  return dist(p, proj) < EPS;
};

/**
 * Counts wall junctions: a corner where two wall ends meet, and a tee where
 * a wall end meets another wall (in its middle, or a third wall at a corner).
 */
export const junctions = (walls: ReadonlyArray<Wall>): { corners: number; tees: number } => {
  const groups: { p: Pt; n: number }[] = [];
  for (const w of walls) {
    for (const p of [w.a, w.b]) {
      const g = groups.find((x) => samePt(x.p, p));
      if (g) g.n++;
      else groups.push({ p, n: 1 });
    }
  }
  let corners = 0;
  let tees = 0;
  for (const g of groups) {
    if (g.n >= 2) {
      corners += 1;
      tees += g.n - 2;
    } else if (walls.some((w) => pointOnSegmentInterior(g.p, w))) {
      tees += 1;
    }
  }
  return { corners, tees };
};

export const openingsOnWall = (story: Story, wallId: string): Opening[] =>
  story.openings.filter((o) => o.wallId === wallId);

export const pointAlong = (w: Wall, offsetFt: number): Pt => {
  const len = wallLength(w) || 1;
  const t = offsetFt / len;
  return { x: w.a.x + (w.b.x - w.a.x) * t, y: w.a.y + (w.b.y - w.a.y) * t };
};

/** The story outline: its closed exterior loop, else its bounding box. */
export const footprintPolygon = (story: Story): Pt[] | null => {
  const poly = outlinePolygon(story);
  if (poly) return poly;
  const b = storyBounds(story);
  return b
    ? [
        { x: b.minX, y: b.minY },
        { x: b.maxX, y: b.minY },
        { x: b.maxX, y: b.maxY },
        { x: b.minX, y: b.maxY },
      ]
    : null;
};

export const pointInPolygon = (p: Pt, poly: ReadonlyArray<Pt>): boolean => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!, b = poly[j]!;
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
};

/** What lies beyond each side of an exposed rectangle. */
export type ExposedSide = 'edge' | 'wall' | 'open';

/**
 * Part of a lower floor that the floor above does not cover: it needs its
 * own roof or a deck. Sides: `edge` = the building edge, `wall` = against
 * the floor above, `open` = more exposed area.
 * minY side = "top" on the plan.
 */
export interface ExposedRect {
  x: number;
  y: number;
  w: number;
  h: number;
  sides: { top: ExposedSide; bottom: ExposedSide; left: ExposedSide; right: ExposedSide };
}

const uniqSorted = (vals: number[]) =>
  [...new Set(vals.map((v) => Math.round(v * 100) / 100))].sort((a, b) => a - b);

export const exposedRects = (lower: Story, upper: Story | undefined): ExposedRect[] => {
  const L = footprintPolygon(lower);
  const U = upper ? footprintPolygon(upper) : null;
  if (!L || !U) return [];
  const xs = uniqSorted([...L, ...U].map((p) => p.x));
  const ys = uniqSorted([...L, ...U].map((p) => p.y));
  const inside = (i: number, j: number) => {
    const c = { x: (xs[i]! + xs[i + 1]!) / 2, y: (ys[j]! + ys[j + 1]!) / 2 };
    return pointInPolygon(c, L) && !pointInPolygon(c, U);
  };
  // Merge cells into horizontal runs, then stack identical runs vertically.
  const rects: { i0: number; i1: number; j0: number; j1: number }[] = [];
  let open = new Map<string, { i0: number; i1: number; j0: number; j1: number }>();
  for (let j = 0; j < ys.length - 1; j++) {
    const next = new Map<string, { i0: number; i1: number; j0: number; j1: number }>();
    for (let i = 0; i < xs.length - 1; i++) {
      if (!inside(i, j)) continue;
      const i0 = i;
      while (i + 1 < xs.length - 1 && inside(i + 1, j)) i++;
      const key = `${i0}-${i}`;
      const prev = open.get(key);
      if (prev) {
        prev.j1 = j;
        next.set(key, prev);
      } else {
        const r = { i0, i1: i, j0: j, j1: j };
        rects.push(r);
        next.set(key, r);
      }
    }
    open = next;
  }
  const classify = (p: Pt): ExposedSide =>
    pointInPolygon(p, U) ? 'wall' : pointInPolygon(p, L) ? 'open' : 'edge';
  const d = 0.05;
  return rects
    .map((r) => {
      const x = xs[r.i0]!, y = ys[r.j0]!;
      const w = xs[r.i1 + 1]! - x, h = ys[r.j1 + 1]! - y;
      return {
        x, y, w, h,
        sides: {
          top: classify({ x: x + w / 2, y: y - d }),
          bottom: classify({ x: x + w / 2, y: y + h + d }),
          left: classify({ x: x - d, y: y + h / 2 }),
          right: classify({ x: x + w + d, y: y + h / 2 }),
        },
      };
    })
    .filter((r) => r.w > 0.5 && r.h > 0.5);
};

/** For a lean-to roof: the side against the floor above (the high side). */
export const shedHighSide = (r: ExposedRect): keyof ExposedRect['sides'] | null => {
  const walls = (Object.keys(r.sides) as (keyof ExposedRect['sides'])[]).filter((k) => r.sides[k] === 'wall');
  if (!walls.length) return null;
  const len = (k: string) => (k === 'top' || k === 'bottom' ? r.w : r.h);
  return walls.sort((a, b) => len(b) - len(a))[0]!;
};

/** Depth of a lean-to: the side perpendicular to its high side. */
export const shedDepth = (r: ExposedRect, high: keyof ExposedRect['sides']): number =>
  high === 'top' || high === 'bottom' ? r.h : r.w;

/** Lengths of a rectangle's sides that sit on the building edge (railing, overhang). */
export const edgeLength = (r: ExposedRect): number =>
  (r.sides.top === 'edge' ? r.w : 0) +
  (r.sides.bottom === 'edge' ? r.w : 0) +
  (r.sides.left === 'edge' ? r.h : 0) +
  (r.sides.right === 'edge' ? r.h : 0);

/**
 * Which sides of a porch rectangle are against the house ('wall') and which
 * are open ('edge'). A side counts as against the house when the point just
 * past it falls inside the story outline.
 */
export const porchSides = (
  r: { x: number; y: number; w: number; h: number },
  story: Story,
): ExposedRect['sides'] => {
  const poly = footprintPolygon(story);
  const d = 0.3;
  const others = (story.porches ?? []).filter((o) => o.x !== r.x || o.y !== r.y || o.w !== r.w || o.h !== r.h);
  const inRect = (p: Pt, o: { x: number; y: number; w: number; h: number }) => p.x > o.x && p.x < o.x + o.w && p.y > o.y && p.y < o.y + o.h;
  // Against the house = 'wall'; joined to another gallery = 'open' (no railing or columns there).
  const side = (p: Pt): ExposedSide =>
    poly && pointInPolygon(p, poly) ? 'wall' : others.some((o) => inRect(p, o)) ? 'open' : 'edge';
  return {
    top: side({ x: r.x + r.w / 2, y: r.y - d }),
    bottom: side({ x: r.x + r.w / 2, y: r.y + r.h + d }),
    left: side({ x: r.x - d, y: r.y + r.h / 2 }),
    right: side({ x: r.x + r.w + d, y: r.y + r.h / 2 }),
  };
};

/** Columns along the open ('edge') sides of a rectangle, about every `spacing` ft. */
export const columnPositions = (
  sides: ExposedRect['sides'],
  r: { x: number; y: number; w: number; h: number },
  spacing: number,
): Pt[] => {
  const pts: Pt[] = [];
  const addLine = (a: Pt, b: Pt) => {
    const L = dist(a, b);
    const n = Math.max(1, Math.ceil(L / Math.max(1, spacing) - 1e-6));
    for (let i = 0; i <= n; i++) {
      const p = { x: a.x + ((b.x - a.x) * i) / n, y: a.y + ((b.y - a.y) * i) / n };
      if (!pts.some((q) => samePt(q, p))) pts.push(p);
    }
  };
  const { x, y, w, h } = r;
  if (sides.top === 'edge') addLine({ x, y }, { x: x + w, y });
  if (sides.bottom === 'edge') addLine({ x, y: y + h }, { x: x + w, y: y + h });
  if (sides.left === 'edge') addLine({ x, y }, { x, y: y + h });
  if (sides.right === 'edge') addLine({ x: x + w, y }, { x: x + w, y: y + h });
  return pts;
};

export const columnCount = (sides: ExposedRect['sides'], r: { x: number; y: number; w: number; h: number }, spacing: number) =>
  columnPositions(sides, r, spacing).length;

/** A room's outline: its exact shape if it has one, else its rectangle. */
export const roomPolygon = (r: Room): Pt[] =>
  r.poly && r.poly.length >= 3
    ? r.poly
    : [{ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y }, { x: r.x + r.w, y: r.y + r.h }, { x: r.x, y: r.y + r.h }];

export const roomArea = (r: Room): number => (r.poly && r.poly.length >= 3 ? polygonArea(r.poly) : r.w * r.h);

export const roomPerimeter = (r: Room): number => {
  const p = roomPolygon(r);
  return p.reduce((s, a, i) => s + dist(a, p[(i + 1) % p.length]!), 0);
};

/** A point inside the room for its label (the centroid, or a nearby inside point). */
export const roomCenter = (r: Room): Pt => {
  const p = roomPolygon(r);
  if (!r.poly) return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
  let a = 0, cx = 0, cy = 0;
  for (let i = 0; i < p.length; i++) {
    const u = p[i]!, v = p[(i + 1) % p.length]!;
    const f = u.x * v.y - v.x * u.y;
    a += f; cx += (u.x + v.x) * f; cy += (u.y + v.y) * f;
  }
  const c = a ? { x: cx / (3 * a), y: cy / (3 * a) } : p[0]!;
  if (pointInPolygon(c, p)) return c;
  // Concave shape: use the middle of the first triangle that lies inside.
  for (let i = 1; i < p.length - 1; i++) {
    const m = { x: (p[0]!.x + p[i]!.x + p[i + 1]!.x) / 3, y: (p[0]!.y + p[i]!.y + p[i + 1]!.y) / 3 };
    if (pointInPolygon(m, p)) return m;
  }
  return c;
};
