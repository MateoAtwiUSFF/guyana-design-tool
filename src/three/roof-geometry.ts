// Roof surfaces as triangles, in world coordinates (x = plan x, y = up,
// z = plan y). Built over the top story's bounding box.
import type { Bounds } from '../model/geometry';
import { monoEnds, monoPoint, monoSlope, sideOverhangs } from '../model/roof';
import type { RoofDesign } from '../model/types';

export type V3 = [number, number, number];
export interface RoofMesh {
  /** Sloped roof surface triangles. */
  roof: V3[][];
  /** Gable-end wall triangles (siding). */
  gables: V3[][];
}

const quad = (a: V3, b: V3, c: V3, d: V3): V3[][] => [
  [a, b, c],
  [a, c, d],
];

/**
 * @param b      top story bounds (plan feet)
 * @param topY   height of the wall tops
 */
export const pitchedRoof = (b: Bounds, roof: RoofDesign, topY: number): RoofMesh => {
  if (roof.type === 'shed') return monoSlopeRoof(b, roof, topY);
  const o = roof.overhangFt;
  const slope = roof.pitch / 12;
  const alongX = roof.ridgeAxis === 'auto' ? b.width >= b.depth : roof.ridgeAxis === 'x';
  // Work in a local frame where the ridge runs along "u" and the span is "v".
  const uMin = alongX ? b.minX : b.minY;
  const uMax = alongX ? b.maxX : b.maxY;
  const vMin = alongX ? b.minY : b.minX;
  const vMax = alongX ? b.maxY : b.maxX;
  const span = vMax - vMin;
  const vMid = (vMin + vMax) / 2;
  const rise = (span / 2) * slope;
  const ridgeY = topY + rise;
  const eaveY = topY - o * slope;
  const P = (u: number, y: number, v: number): V3 => (alongX ? [u, y, v] : [v, y, u]);

  if (roof.type === 'gable') {
    const u0 = uMin - o, u1 = uMax + o;
    const roofTris = [
      ...quad(P(u0, eaveY, vMin - o), P(u1, eaveY, vMin - o), P(u1, ridgeY, vMid), P(u0, ridgeY, vMid)),
      ...quad(P(u1, eaveY, vMax + o), P(u0, eaveY, vMax + o), P(u0, ridgeY, vMid), P(u1, ridgeY, vMid)),
    ];
    const gables = [
      [P(uMin, topY, vMin), P(uMin, topY, vMax), P(uMin, ridgeY, vMid)],
      [P(uMax, topY, vMax), P(uMax, topY, vMin), P(uMax, ridgeY, vMid)],
    ];
    return { roof: roofTris, gables };
  }

  // Hip: ridge shortened by half the span at each end (equal pitch all round).
  const half = span / 2;
  const r0 = Math.min(uMin + half, (uMin + uMax) / 2);
  const r1 = Math.max(uMax - half, (uMin + uMax) / 2);
  const e = { u0: uMin - o, u1: uMax + o, v0: vMin - o, v1: vMax + o };
  const ridgeA = P(r0, ridgeY, vMid), ridgeB = P(r1, ridgeY, vMid);
  const c00 = P(e.u0, eaveY, e.v0), c10 = P(e.u1, eaveY, e.v0), c11 = P(e.u1, eaveY, e.v1), c01 = P(e.u0, eaveY, e.v1);
  return {
    roof: [
      ...quad(c00, c10, ridgeB, ridgeA),
      ...quad(c11, c01, ridgeA, ridgeB),
      [c10, c11, ridgeB],
      [c01, c00, ridgeA],
    ],
    gables: [],
  };
};

/**
 * A mono-slope: one plane, high along `roof.highSide`, meeting the low wall at
 * the wall plate. Each side has its own overhang. The high wall and the two
 * end triangles are closed with siding.
 */
export const monoSlopeRoof = (b: Bounds, roof: RoofDesign, topY: number): RoofMesh => {
  const o = sideOverhangs(roof);
  const { high, low, span, rise } = monoSlope(b, roof);
  const { u0, u1, end0, end1 } = monoEnds(b, roof);
  const at = monoPoint(b, roof, topY);
  const V = (u: number, v: number, y?: number): V3 => {
    const p = at(u, v, y);
    return [p.x, p.z, p.y];
  };
  const ua = u0 - o[end0], ub = u1 + o[end1];
  const va = -o[high], vb = span + o[low];
  const roofTris = quad(V(ua, va), V(ub, va), V(ub, vb), V(ua, vb));
  const top = topY + rise;
  const gables: V3[][] = [
    // The high wall above the wall plate.
    ...quad(V(u0, 0, topY), V(u1, 0, topY), V(u1, 0, top), V(u0, 0, top)),
    // The triangles at each end.
    [V(u0, 0, topY), V(u0, span, topY), V(u0, 0, top)],
    [V(u1, span, topY), V(u1, 0, topY), V(u1, 0, top)],
  ];
  return { roof: roofTris, gables };
};

/**
 * Gives a roof surface thickness: the given triangles are the underside
 * (soffit); a copy `th` higher is the top, and the open edges get fascia.
 */
export const thicken = (tris: V3[][], th: number): { top: V3[][]; under: V3[][]; edges: V3[][] } => {
  const up = (p: V3): V3 => [p[0], p[1] + th, p[2]];
  const key = (p: V3) => p.map((v) => v.toFixed(3)).join(',');
  const count = new Map<string, { a: V3; b: V3; n: number }>();
  for (const t of tris) {
    for (let i = 0; i < 3; i++) {
      const a = t[i]!, b = t[(i + 1) % 3]!;
      const k = [key(a), key(b)].sort().join('|');
      const e = count.get(k);
      if (e) e.n++;
      else count.set(k, { a, b, n: 1 });
    }
  }
  const edges: V3[][] = [];
  for (const { a, b, n } of count.values()) {
    if (n === 1) edges.push(...quad(a, b, up(b), up(a)));
  }
  return {
    top: tris.map((t) => t.map(up)),
    under: tris.map((t) => [t[0]!, t[2]!, t[1]!]),
    edges,
  };
};

export type RectSide = 'top' | 'bottom' | 'left' | 'right';

/**
 * A lean-to over a plan rectangle, high against `high` and sloping down to
 * the opposite side. `baseY` is the height of the low wall top; overhang is
 * added on the sides listed in `overhangSides`.
 */
export const shedRoof = (
  r: { x: number; y: number; w: number; h: number },
  high: RectSide,
  pitch: number,
  baseY: number,
  overhang: number,
  overhangSides: RectSide[],
): RoofMesh => {
  const s = pitch / 12;
  const ext = (side: RectSide) => (overhangSides.includes(side) ? overhang : 0);
  // Local frame: u along the high side, v away from it (0 = high side).
  const alongX = high === 'top' || high === 'bottom';
  const depth = alongX ? r.h : r.w;
  const uMin = (alongX ? r.x : r.y) - ext(alongX ? 'left' : 'top');
  const uMax = (alongX ? r.x + r.w : r.y + r.h) + ext(alongX ? 'right' : 'bottom');
  const low: RectSide = high === 'top' ? 'bottom' : high === 'bottom' ? 'top' : high === 'left' ? 'right' : 'left';
  const vEnd = depth + ext(low);
  const highY = baseY + depth * s;
  const yAt = (v: number) => highY - v * s;
  const P = (u: number, v: number): V3 => {
    const y = yAt(v);
    if (high === 'top') return [u, y, r.y + v];
    if (high === 'bottom') return [u, y, r.y + r.h - v];
    if (high === 'left') return [r.x + v, y, u];
    return [r.x + r.w - v, y, u];
  };
  const roof = quad(P(uMin, 0), P(uMax, 0), P(uMax, vEnd), P(uMin, vEnd));
  // Close the triangle between the wall top and the roof on edge-side ends.
  const gables: V3[][] = [];
  const endSides: [RectSide, number][] = alongX
    ? [['left', r.x], ['right', r.x + r.w]]
    : [['top', r.y], ['bottom', r.y + r.h]];
  for (const [side, u] of endSides) {
    if (!overhangSides.includes(side)) continue;
    const at = (v: number, y: number): V3 => {
      const p = P(u, v);
      return [p[0], y, p[2]];
    };
    gables.push([at(0, baseY), at(depth, baseY), at(0, highY)]);
  }
  return { roof, gables };
};
