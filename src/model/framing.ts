// An approximation of the cold-formed steel (CFS) frame for the framing
// view: wall tracks and studs, king studs, headers, sills and cripples at
// openings, floor joists, and roof trusses. Every member is a straight
// segment in world feet (x = plan x, y = up, z = plan y).
import { pitchedRoof, type V3 } from '../three/roof-geometry';
import { storyBounds, wallHeightOf, wallLength, type Bounds } from './geometry';
import { storyElevation } from './levels';
import type { Design, Story } from './types';

export type MemberKind = 'track' | 'stud' | 'header' | 'joist' | 'truss';

export interface Member {
  kind: MemberKind;
  a: V3;
  b: V3;
  /** Section: depth (in the wall's plane across the member) and flange width, feet. */
  depth: number;
  width: number;
}

const STUD_OC = 16 / 12;
const JOIST_OC = 16 / 12;
const TRUSS_OC = 2;
const STUD_D = 3.625 / 12, FLANGE = 1.625 / 12;
const JOIST_D = 8 / 12;
const CHORD_D = 3.625 / 12;

/** Stations every `oc` from `from` to `to`, always including both ends. */
const stations = (from: number, to: number, oc: number) => {
  const out: number[] = [];
  for (let s = from; s < to - 0.2; s += oc) out.push(s);
  out.push(to);
  return out;
};

/** Roof bounds over the top floor (outside faces, plus galleries under the main roof). */
export const roofBounds = (story: Story, wallT = 0.5): Bounds | null => {
  const b = storyBounds(story);
  if (!b) return null;
  const h = wallT / 2;
  let minX = b.minX - h, minY = b.minY - h, maxX = b.maxX + h, maxY = b.maxY + h;
  for (const p of story.porches ?? []) {
    if (p.roof !== 'main') continue;
    minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x + p.w); maxY = Math.max(maxY, p.y + p.h);
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, depth: maxY - minY };
};

/** Height of the roof surface above plan point (x, z), or null where there is no roof. */
const heightOn = (tris: V3[][], x: number, z: number): number | null => {
  let best: number | null = null;
  for (const [p, q, r] of tris as [V3, V3, V3][]) {
    const d = (q[2] - r[2]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[2] - r[2]);
    if (Math.abs(d) < 1e-9) continue;
    const l1 = ((q[2] - r[2]) * (x - r[0]) + (r[0] - q[0]) * (z - r[2])) / d;
    const l2 = ((r[2] - p[2]) * (x - r[0]) + (p[0] - r[0]) * (z - r[2])) / d;
    const l3 = 1 - l1 - l2;
    if (l1 < -1e-6 || l2 < -1e-6 || l3 < -1e-6) continue;
    const y = l1 * p[1] + l2 * q[1] + l3 * r[1];
    if (best == null || y > best) best = y;
  }
  return best;
};

const wallMembers = (design: Design, story: Story, y0: number): Member[] => {
  const out: Member[] = [];
  const m = (kind: MemberKind, a: V3, b: V3, depth = STUD_D, width = FLANGE): Member => ({ kind, a, b, depth, width });
  for (const w of story.walls) {
    const L = wallLength(w);
    if (L < 0.3) continue;
    const H = wallHeightOf(w, design.wallHeightFt);
    const ux = (w.b.x - w.a.x) / L, uz = (w.b.y - w.a.y) / L;
    const at = (s: number, y: number): V3 => [w.a.x + ux * s, y, w.a.y + uz * s];
    // Bottom and top tracks.
    out.push(m('track', at(0, y0 + 0.03), at(L, y0 + 0.03)), m('track', at(0, y0 + H - 0.03), at(L, y0 + H - 0.03)));
    // A pocket door's frame spans the doorway and the pocket beside it (no studs where the door slides in).
    const ops = story.openings.filter((o) => o.wallId === w.id).map((o) => {
      const pocket = o.kind === 'door' && o.style === 'pocket' ? o.widthFt : 0;
      return {
        s0: o.offsetFt - o.widthFt / 2 - (o.hingeFlip ? 0 : pocket),
        s1: o.offsetFt + o.widthFt / 2 + (o.hingeFlip ? pocket : 0),
        sill: o.sillFt, head: o.sillFt + o.heightFt,
      };
    });
    const inOpening = (s: number) => ops.find((o) => s > o.s0 - 0.1 && s < o.s1 + 0.1);
    for (const s of stations(0, L, STUD_OC)) {
      const o = inOpening(s);
      if (!o) { out.push(m('stud', at(s, y0), at(s, y0 + H))); continue; }
      // Cripples above the header and below the sill.
      if (o.head + 0.6 < H) out.push(m('stud', at(s, y0 + o.head + 0.5), at(s, y0 + H)));
      if (o.sill > 0.3) out.push(m('stud', at(s, y0), at(s, y0 + o.sill - 0.05)));
    }
    for (const o of ops) {
      const s0 = Math.max(0.05, o.s0), s1 = Math.min(L - 0.05, o.s1);
      // King studs (full height) and jack studs at each side.
      for (const s of [s0 - 0.07, s1 + 0.07]) out.push(m('stud', at(s, y0), at(s, y0 + H)));
      for (const s of [s0 + 0.05, s1 - 0.05]) out.push(m('stud', at(s, y0), at(s, y0 + o.head)));
      // Box header over the opening, sill track under a window.
      out.push(m('header', at(s0 - 0.1, y0 + o.head + 0.25), at(s1 + 0.1, y0 + o.head + 0.25), STUD_D, 0.5));
      if (o.sill > 0) out.push(m('track', at(s0, y0 + o.sill), at(s1, y0 + o.sill)));
    }
  }
  return out;
};

/** Joists across the short side of the floor, under level y. */
const floorMembers = (story: Story, y: number): Member[] => {
  const b = storyBounds(story);
  if (!b) return [];
  const out: Member[] = [];
  const yj = y - JOIST_D / 2;
  const alongX = b.width <= b.depth; // joists span the short way, spaced along the long way
  const m = (a: V3, c: V3): Member => ({ kind: 'joist', a, b: c, depth: JOIST_D, width: FLANGE });
  if (alongX) for (const z of stations(b.minY, b.maxY, JOIST_OC)) out.push(m([b.minX, yj, z], [b.maxX, yj, z]));
  else for (const x of stations(b.minX, b.maxX, JOIST_OC)) out.push(m([x, yj, b.minY], [x, yj, b.maxY]));
  // Rim track all round.
  out.push(m([b.minX, yj, b.minY], [b.maxX, yj, b.minY]), m([b.minX, yj, b.maxY], [b.maxX, yj, b.maxY]), m([b.minX, yj, b.minY], [b.minX, yj, b.maxY]), m([b.maxX, yj, b.minY], [b.maxX, yj, b.maxY]));
  return out;
};

const trussMembers = (design: Design, top: Story, topY: number): Member[] => {
  const b = roofBounds(top);
  if (!b) return [];
  const out: Member[] = [];
  const m = (a: V3, c: V3): Member => ({ kind: 'truss', a, b: c, depth: CHORD_D, width: FLANGE });
  const roof = design.roof;
  // Trusses run across the span; stations step along the ridge.
  let alongX: boolean;
  if (roof.type === 'shed') alongX = roof.highSide !== 'left' && roof.highSide !== 'right'; // slope runs front to back
  else if (roof.type === 'flat') alongX = b.width >= b.depth;
  else alongX = roof.ridgeAxis === 'auto' ? b.width >= b.depth : roof.ridgeAxis === 'x';
  const [u0, u1, v0, v1] = alongX ? [b.minX, b.maxX, b.minY, b.maxY] : [b.minY, b.maxY, b.minX, b.maxX];
  const P = (u: number, y: number, v: number): V3 => (alongX ? [u, y, v] : [v, y, u]);
  const tris = roof.type === 'flat' ? null : pitchedRoof(b, roof, topY).roof;
  const N = 8;
  for (const u of stations(u0 + 0.1, u1 - 0.1, TRUSS_OC)) {
    const vs = Array.from({ length: N + 1 }, (_, i) => v0 + ((v1 - v0) * i) / N);
    const hs = vs.map((v) => {
      if (!tris) return topY + 0.45;
      const [x, z] = alongX ? [u, v] : [v, u];
      const h = heightOn(tris, x, z);
      return Math.max(topY + 0.3, (h ?? topY) - 0.2);
    });
    out.push(m(P(u, topY + 0.05, v0), P(u, topY + 0.05, v1)));
    for (let i = 0; i < N; i++) {
      out.push(m(P(u, hs[i]!, vs[i]!), P(u, hs[i + 1]!, vs[i + 1]!)));
      // Web: vertical at each panel point, diagonal across each panel.
      if (i > 0) out.push(m(P(u, topY + 0.05, vs[i]!), P(u, hs[i]!, vs[i]!)));
      const up = i < N / 2;
      out.push(m(P(u, topY + 0.05, vs[up ? i : i + 1]!), P(u, hs[up ? i + 1 : i]!, vs[up ? i + 1 : i]!)));
    }
  }
  return out;
};

/** The whole frame. */
export const framingMembers = (design: Design): Member[] => {
  const stories = design.stories.filter((s) => s.walls.length);
  const out: Member[] = [];
  stories.forEach((st, i) => {
    const y0 = storyElevation(design, i);
    out.push(...wallMembers(design, st, y0));
    if (i > 0 || design.foundation === 'raised') out.push(...floorMembers(st, y0));
  });
  const top = stories[stories.length - 1];
  if (top) out.push(...trussMembers(design, top, storyElevation(design, stories.length - 1) + design.wallHeightFt));
  return out;
};
