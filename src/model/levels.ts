import { storyBounds } from './geometry';
// Heights shared by the 3D view and the estimate. Feet.
import type { Design, Dir, Stair } from './types';

/** Floor system depth between stories. */
export const SLAB_FT = 0.67;
/** Floor height of a raised (elevated) house above the ground: room to stand underneath. */
export const RAISED_FT = 8.5;
/** Finished floor of a slab house above the ground (kept well above the road crown). */
export const SLAB_FLOOR_FT = 1.5;
/** Stair geometry used for drawing (pricing counts risers from settings). */
export const RISER_FT = 7.5 / 12;
export const TREAD_FT = 10 / 12;

export const storyElevation = (design: Pick<Design, 'foundation' | 'wallHeightFt'>, i: number) =>
  (design.foundation === 'raised' ? RAISED_FT : SLAB_FLOOR_FT) + i * (design.wallHeightFt + SLAB_FT);

/** Bottom and top heights of a stair. */
export const stairLevels = (design: Pick<Design, 'foundation' | 'wallHeightFt'>, s: Pick<Stair, 'from' | 'fromGround'>) =>
  s.from < 0
    ? { bottom: 0, top: storyElevation(design, 0) }
    : { bottom: s.fromGround ? 0 : storyElevation(design, s.from), top: storyElevation(design, s.from + 1) };

/** Outside stairs start at the ground. */
export const isOutsideStair = (s: Pick<Stair, 'from' | 'fromGround'>) => s.from < 0 || !!s.fromGround;

export const DIR_VEC: Record<Dir, { x: number; y: number }> = {
  n: { x: 0, y: -1 },
  s: { x: 0, y: 1 },
  e: { x: 1, y: 0 },
  w: { x: -1, y: 0 },
};

/** Shallowest and deepest tread the stair length can be set to, feet. */
export const TREAD_MIN_FT = 9 / 12;
export const TREAD_MAX_FT = 18 / 12;
export const treadOf = (s: Pick<Stair, 'treadFt'>) => Math.min(TREAD_MAX_FT, Math.max(TREAD_MIN_FT, s.treadFt ?? TREAD_FT));

export interface Flight {
  /** Centre of the flight's top edge on the plan. */
  start: { x: number; y: number };
  /** Direction the flight runs DOWN, as a unit vector on the plan. */
  dir: { x: number; y: number };
  risers: number;
  /** Height of the floor or landing at its top. */
  topLevel: number;
  run: number;
  width: number;
}

/**
 * Stair geometry: risers, flights, landing and the plan rectangle it covers.
 * A U-shaped stair goes down `dir`, turns on a landing, and comes back
 * beside itself on the `turn` side (right or left when facing down).
 */
export const stairGeometry = (design: Pick<Design, 'foundation' | 'wallHeightFt'>, s: Stair) => {
  const { bottom, top } = stairLevels(design, s);
  const risers = Math.max(1, Math.ceil((top - bottom) / RISER_FT - 1e-6));
  const rise = (top - bottom) / risers;
  const n = DIR_VEC[s.dir];
  const w = s.widthFt;
  const tread = treadOf(s);
  const flights: Flight[] = [];
  let landing: { x: number; y: number; w: number; h: number; level: number } | null = null;
  const pts: { x: number; y: number }[] = [];
  const perp = { x: -n.y, y: n.x }; // right-hand side when facing down the stair
  const box = (a: { x: number; y: number }, len: number) => {
    for (const t of [0, len]) for (const k of [-w / 2, w / 2]) pts.push({ x: a.x + n.x * t + perp.x * k, y: a.y + n.y * t + perp.y * k });
  };
  if (s.shape === 'u' && risers >= 4) {
    const upper = Math.ceil(risers / 2), lower = risers - upper;
    const runU = upper * tread, runL = lower * tread;
    const reach = Math.max(runU, runL);
    const side = s.turn === 'left' ? -1 : 1;
    const gap = 0.25;
    const o = { x: perp.x * side * (w + gap), y: perp.y * side * (w + gap) };
    flights.push({ start: { x: s.x, y: s.y }, dir: n, risers: upper, topLevel: top, run: runU, width: w });
    const level = top - upper * rise;
    const lowerStart = { x: s.x + o.x + n.x * reach, y: s.y + o.y + n.y * reach };
    flights.push({ start: lowerStart, dir: { x: -n.x, y: -n.y }, risers: lower, topLevel: level, run: runL, width: w });
    box({ x: s.x, y: s.y }, reach + w);
    box({ x: s.x + o.x, y: s.y + o.y }, reach + w);
    const lp = [] as { x: number; y: number }[];
    for (const base of [{ x: s.x, y: s.y }, { x: s.x + o.x, y: s.y + o.y }])
      for (const t of [reach, reach + w]) for (const k of [-w / 2, w / 2]) lp.push({ x: base.x + n.x * t + perp.x * k, y: base.y + n.y * t + perp.y * k });
    const lx = Math.min(...lp.map((p) => p.x)), ly = Math.min(...lp.map((p) => p.y));
    landing = { x: lx, y: ly, w: Math.max(...lp.map((p) => p.x)) - lx, h: Math.max(...lp.map((p) => p.y)) - ly, level };
  } else {
    const run = risers * tread;
    flights.push({ start: { x: s.x, y: s.y }, dir: n, risers, topLevel: top, run, width: w });
    box({ x: s.x, y: s.y }, run);
  }
  const x = Math.min(...pts.map((p) => p.x)), y = Math.min(...pts.map((p) => p.y));
  const rect = { x, y, w: Math.max(...pts.map((p) => p.x)) - x, h: Math.max(...pts.map((p) => p.y)) - y };
  const run = flights[0]!.run;
  const end = { x: s.x + n.x * run, y: s.y + n.y * run };
  return { bottom, top, risers, rise, run, end, rect, flights, landing };
};

/**
 * Where the piers stand under a raised house: a grid about 8 ft apart, every
 * other one inside. A pier that would stand in a stair moves to its edge.
 */
export const pierPositions = (design: Pick<Design, 'foundation' | 'wallHeightFt' | 'stories' | 'stairs'>): { x: number; y: number }[] => {
  const ground = design.stories[0];
  if (!ground) return [];
  const clear = 0.5;
  const rects = (design.stairs ?? []).filter((s) => s.from < 0).map((s) => stairGeometry(design, s).rect);
  const b = storyBounds(ground);
  if (!b) return [];
  const nx = Math.max(2, Math.round(b.width / 8) + 1);
  const nz = Math.max(2, Math.round(b.depth / 8) + 1);
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < nx; i++)
    for (let j = 0; j < nz; j++) {
      if (i > 0 && i < nx - 1 && j > 0 && j < nz - 1 && (i + j) % 2) continue;
      const p = { x: b.minX + (b.width * i) / (nx - 1), y: b.minY + (b.depth * j) / (nz - 1) };
      const edge = i === 0 || i === nx - 1 || j === 0 || j === nz - 1;
      const r = edge ? undefined : rects.find((q) => p.x > q.x - clear && p.x < q.x + q.w + clear && p.y > q.y - clear && p.y < q.y + q.h + clear);
      if (r) {
        const ways = [{ x: r.x - clear, y: p.y }, { x: r.x + r.w + clear, y: p.y }, { x: p.x, y: r.y - clear }, { x: p.x, y: r.y + r.h + clear }]
          .filter((q) => q.x > b.minX + clear && q.x < b.minX + b.width - clear && q.y > b.minY + clear && q.y < b.minY + b.depth - clear);
        ways.sort((m, n) => Math.hypot(m.x - p.x, m.y - p.y) - Math.hypot(n.x - p.x, n.y - p.y));
        out.push(ways[0] ?? p);
      } else out.push(p);
    }
  return out;
};
