// Adding and finding the concrete a user draws: columns, beams, outside
// slabs, square footings and turndowns.
import { uid } from './factory';
import { exteriorWalls } from './geometry';
import { storyElevation } from './levels';
import type { ConcreteDesign, Design, Pt } from './types';

export type ConcreteKind = 'column' | 'beam' | 'slab' | 'footing' | 'turndown';

export const CONCRETE_LABELS: Record<ConcreteKind, string> = {
  column: 'Column',
  beam: 'Beam',
  slab: 'Slab',
  footing: 'Footing',
  turndown: 'Turndown',
};

export const CONCRETE_DEFAULTS = {
  columnSizeIn: 12,
  beamWidthIn: 8,
  beamDepthIn: 12,
  slabIn: 4,
  footingFt: 2,
  footingDepthIn: 12,
  turndownWidthIn: 12,
  turndownDepthIn: 18,
};

/** The design's concrete, created empty if it has none. */
export const concreteOf = (d: Design): ConcreteDesign => {
  d.concrete ??= { columns: [], beams: [], slabs: [], footings: [], turndowns: [] };
  const c = d.concrete;
  c.columns ??= []; c.beams ??= []; c.slabs ??= []; c.footings ??= []; c.turndowns ??= [];
  return c;
};

/** Top of the walls on a floor, feet above the ground. */
export const wallTop = (d: Design, story: number) => storyElevation(d, story) + d.wallHeightFt;

/** Is the column seen on this floor's plan (does it reach above the floor)? */
export const columnOnStory = (d: Design, heightFt: number, story: number) => storyElevation(d, story) < heightFt - 0.5;

/** Which floor's plan a beam belongs to: the one whose wall top it sits nearest. */
export const beamStory = (d: Design, topFt: number) => {
  let best = 0;
  d.stories.forEach((_, i) => { if (Math.abs(wallTop(d, i) - topFt) < Math.abs(wallTop(d, best) - topFt)) best = i; });
  return best;
};

/** Add a square footing under every column that has none. Returns how many were added. */
export const footingsUnderColumns = (d: Design): number => {
  const c = concreteOf(d);
  let n = 0;
  for (const col of c.columns) {
    if (c.footings.some((f) => Math.abs(f.x - col.x) < 0.75 && Math.abs(f.y - col.y) < 0.75)) continue;
    c.footings.push({ id: uid('ftg'), x: col.x, y: col.y, sizeFt: Math.max(CONCRETE_DEFAULTS.footingFt, Math.ceil((col.sizeIn / 12 + 1.5) * 2) / 2), depthIn: CONCRETE_DEFAULTS.footingDepthIn });
    n++;
  }
  return n;
};

const sameSeg = (a: Pt, b: Pt, c: Pt, e: Pt) =>
  (Math.hypot(a.x - c.x, a.y - c.y) < 0.2 && Math.hypot(b.x - e.x, b.y - e.y) < 0.2) || (Math.hypot(a.x - e.x, a.y - e.y) < 0.2 && Math.hypot(b.x - c.x, b.y - c.y) < 0.2);

/**
 * Run turndowns along the edges of a slab: the house slab (its outside
 * walls) or one of the outside slabs. Returns how many runs were added.
 */
export const turndownsAlongEdges = (d: Design, slabId?: string): number => {
  const c = concreteOf(d);
  let segs: [Pt, Pt][];
  if (slabId) {
    const pts = c.slabs.find((s) => s.id === slabId)?.pts ?? [];
    segs = pts.length >= 3 ? pts.map((a, i) => [a, pts[(i + 1) % pts.length]!]) : [];
  } else segs = d.stories[0] ? exteriorWalls(d.stories[0]).map((w) => [w.a, w.b]) : [];
  let n = 0;
  segs.forEach(([a, b]) => {
    if (Math.hypot(b.x - a.x, b.y - a.y) < 0.5) return;
    if (c.turndowns.some((t) => sameSeg(t.a, t.b, a, b))) return;
    c.turndowns.push({ id: uid('td'), a: { ...a }, b: { ...b }, widthIn: CONCRETE_DEFAULTS.turndownWidthIn, depthIn: CONCRETE_DEFAULTS.turndownDepthIn });
    n++;
  });
  return n;
};

/** Remove one concrete item. */
export const removeConcrete = (d: Design, kind: ConcreteKind, id: string) => {
  const c = concreteOf(d);
  if (kind === 'column') c.columns = c.columns.filter((x) => x.id !== id);
  else if (kind === 'beam') c.beams = c.beams.filter((x) => x.id !== id);
  else if (kind === 'slab') c.slabs = c.slabs.filter((x) => x.id !== id);
  else if (kind === 'footing') c.footings = c.footings.filter((x) => x.id !== id);
  else c.turndowns = c.turndowns.filter((x) => x.id !== id);
};
