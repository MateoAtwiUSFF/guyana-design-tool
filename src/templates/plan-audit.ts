// Checks a plan the way an architect would walk it: doors that hit each other
// or a stair, stairs with no room to step on or off, and rooms you can't get
// to. Used by the tests that guard the starting designs.
import { FURNITURE } from '../model/catalog';
import { footprintPolygon, pointInPolygon } from '../model/geometry';
import { DIR_VEC, stairGeometry } from '../model/levels';
import type { Design, Opening, Pt, Story, Wall } from '../model/types';

export interface Box { x0: number; y0: number; x1: number; y1: number }
export interface Issue { floor: number; what: string }

/** Clear floor wanted at the top and bottom of a stair, feet (IRC R311.7.6). */
export const STAIR_LANDING_FT = 3;
/** Half the width of the clear path a person needs, feet. */
const BODY_FT = 0.95;
const CELL = 0.25;

export const boxesHit = (a: Box, b: Box, tol = 0.05) => a.x0 < b.x1 - tol && b.x0 < a.x1 - tol && a.y0 < b.y1 - tol && b.y0 < a.y1 - tol;
const boxAround = (pts: Pt[]): Box => ({
  x0: Math.min(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)),
  x1: Math.max(...pts.map((p) => p.x)), y1: Math.max(...pts.map((p) => p.y)),
});

const frame = (w: Wall, o: Opening) => {
  const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1;
  const u = { x: (w.b.x - w.a.x) / L, y: (w.b.y - w.a.y) / L };
  const c = { x: w.a.x + u.x * o.offsetFt, y: w.a.y + u.y * o.offsetFt };
  return { u, c, L };
};

/** Floor a door's leaf (or leaves) sweeps as it opens. Null for doors that don't swing. */
export const doorSweep = (w: Wall, o: Opening): Box | null => {
  if (o.kind !== 'door' || ['sliding', 'pocket', 'barn', 'cased', 'arched'].includes(o.style ?? 'single')) return null;
  const { u, c } = frame(w, o);
  const side = o.swingFlip ? -1 : 1;
  const n = { x: -u.y * side, y: u.x * side };
  const deep = o.style === 'double' || o.style === 'french' ? o.widthFt / 2 : o.style === 'bifold' ? o.widthFt * 0.42 : o.widthFt;
  return boxAround([-0.5, 0.5].flatMap((t) => [0, deep].map((k) => ({ x: c.x + u.x * t * o.widthFt + n.x * k, y: c.y + u.y * t * o.widthFt + n.y * k }))));
};

/** The two floor areas in front of and behind a doorway that must stay clear. */
const doorway = (w: Wall, o: Opening, deep: number): Box[] => {
  const { u, c } = frame(w, o);
  return [1, -1].map((s) => boxAround([-0.5, 0.5].flatMap((t) => [0, deep].map((k) => ({ x: c.x + u.x * t * o.widthFt - u.y * s * k, y: c.y + u.y * t * o.widthFt + u.x * s * k })))));
};

const furnitureBox = (f: Story['furniture'][number]): Box => {
  const c = FURNITURE[f.kind];
  const [w, d] = f.rotation % 180 === 0 ? [f.w ?? c.w, f.d ?? c.d] : [f.d ?? c.d, f.w ?? c.w];
  return { x0: f.x - w / 2, y0: f.y - d / 2, x1: f.x + w / 2, y1: f.y + d / 2 };
};

/** Each stair's footprint on a floor, and the clear floor needed where people get on or off. */
export const stairsOnFloor = (d: Design, floor: number) =>
  (d.stairs ?? []).flatMap((s) => {
    const g = stairGeometry(d, s);
    const n = DIR_VEC[s.dir], w = s.widthFt;
    const box = { x0: g.rect.x, y0: g.rect.y, x1: g.rect.x + g.rect.w, y1: g.rect.y + g.rect.h };
    const pad = (p: Pt, out: Pt) => {
      const side = { x: -out.y, y: out.x };
      return boxAround([-w / 2, w / 2].flatMap((k) => [0, STAIR_LANDING_FT].map((t) => ({ x: p.x + side.x * k + out.x * t, y: p.y + side.y * k + out.y * t }))));
    };
    const res: { box: Box; pad: Box; top: boolean; outside: boolean }[] = [];
    const st = d.stories[Math.max(0, s.from)];
    const fp = st ? footprintPolygon(st) : null;
    const outside = !!fp && !pointInPolygon({ x: g.rect.x + g.rect.w / 2, y: g.rect.y + g.rect.h / 2 }, fp);
    if (s.from + 1 === floor) res.push({ box, pad: pad({ x: s.x, y: s.y }, { x: -n.x, y: -n.y }), top: true, outside });
    if (s.from === floor) {
      const last = g.flights[g.flights.length - 1]!;
      const foot = { x: last.start.x + last.dir.x * last.run, y: last.start.y + last.dir.y * last.run };
      res.push({ box, pad: pad(foot, last.dir), top: false, outside });
    }
    return res;
  });

export const auditDesign = (d: Design): Issue[] => {
  const issues: Issue[] = [];
  d.stories.forEach((st, floor) => {
    const say = (what: string) => issues.push({ floor, what });
    const fp = footprintPolygon(st);
    if (!fp) return say('no closed outline');
    const wallOf = (o: Opening) => st.walls.find((w) => w.id === o.wallId)!;
    const doors = st.openings.filter((o) => o.kind === 'door');
    const roomAt = (p: Pt) => st.rooms.find((r) => (r.poly ? pointInPolygon(p, r.poly) : p.x > r.x && p.x < r.x + r.w && p.y > r.y && p.y < r.y + r.h));
    const nameOf = (o: Opening) => {
      const { u, c } = frame(wallOf(o), o);
      return [1, -1].map((s) => roomAt({ x: c.x - u.y * s, y: c.y + u.x * s })?.name ?? 'outside').join('|');
    };
    const furniture = st.furniture.filter((f) => f.kind !== 'rug' && f.kind !== 'upperCabinet').map(furnitureBox);
    const stairs = stairsOnFloor(d, floor);

    // Doors: swings must not cross each other, a wall, a stair or furniture.
    const sweeps = doors.map((o) => ({ o, box: doorSweep(wallOf(o), o) }));
    sweeps.forEach((a, i) => {
      for (const b of sweeps.slice(i + 1)) if (a.box && b.box && boxesHit(a.box, b.box)) say(`doors hit each other: ${nameOf(a.o)} and ${nameOf(b.o)}`);
      // A door standing in front of another doorway blocks it.
      for (const b of sweeps) {
        if (a === b || !a.box) continue;
        if (doorway(wallOf(b.o), b.o, 1).some((z) => boxesHit(a.box!, z))) say(`door swings across a doorway: ${nameOf(a.o)} and ${nameOf(b.o)}`);
      }
      if (!a.box) return;
      const own = wallOf(a.o);
      for (const w of st.walls) {
        if (w === own) continue;
        for (let t = 0; t <= 1; t += 0.01) {
          const p = { x: w.a.x + (w.b.x - w.a.x) * t, y: w.a.y + (w.b.y - w.a.y) * t };
          if (p.x > a.box.x0 + 0.2 && p.x < a.box.x1 - 0.2 && p.y > a.box.y0 + 0.2 && p.y < a.box.y1 - 0.2) { say(`door swings into a wall: ${nameOf(a.o)}`); break; }
        }
      }
      for (const s of stairs) if (boxesHit(a.box, s.box)) say(`door swings over the stair: ${nameOf(a.o)}`);
      for (const s of stairs) if (!s.outside && boxesHit(a.box, s.pad)) say(`door swings onto the stair landing: ${nameOf(a.o)}`);
      for (const f of furniture) if (boxesHit(a.box, f)) say(`door hits furniture: ${nameOf(a.o)}`);
    });
    // Doors need a bit of wall beside them for the frame and trim.
    for (const o of doors) {
      const w = wallOf(o), { u, c, L } = frame(w, o);
      const ends = [o.offsetFt - o.widthFt / 2, o.offsetFt + o.widthFt / 2];
      if (ends[0]! < 0.25 || ends[1]! > L - 0.25) say(`door too close to the end of its wall: ${nameOf(o)}`);
      for (const x of st.walls) {
        if (x === w) continue;
        for (const e of [x.a, x.b]) {
          const along = (e.x - c.x) * u.x + (e.y - c.y) * u.y, off = Math.abs((e.x - c.x) * -u.y + (e.y - c.y) * u.x);
          if (off < 0.3 && Math.abs(along) < o.widthFt / 2 + 0.2) say(`a wall meets a doorway: ${nameOf(o)}`);
        }
      }
      const other = st.openings.find((q) => q !== o && q.wallId === o.wallId && Math.abs(q.offsetFt - o.offsetFt) < (q.widthFt + o.widthFt) / 2 + 0.3);
      if (other) say(`openings overlap on one wall: ${nameOf(o)}`);
    }

    // Stairs: a clear landing inside the house, not under a wall or furniture.
    for (const s of stairs) {
      const end = s.top ? 'top' : 'foot';
      if (s.outside) continue;
      const pts = [[s.pad.x0 + 0.15, s.pad.y0 + 0.15], [s.pad.x1 - 0.15, s.pad.y0 + 0.15], [s.pad.x0 + 0.15, s.pad.y1 - 0.15], [s.pad.x1 - 0.15, s.pad.y1 - 0.15]];
      if (!pts.every(([x, y]) => pointInPolygon({ x: x!, y: y! }, fp))) say(`stair ${end} opens outside the house`);
      for (const w of st.walls) for (let t = 0; t <= 1; t += 0.01) {
        const x = w.a.x + (w.b.x - w.a.x) * t, y = w.a.y + (w.b.y - w.a.y) * t;
        const inn = (b: Box, k: number) => x > b.x0 + k && x < b.x1 - k && y > b.y0 + k && y < b.y1 - k;
        if (inn(s.box, 0.2)) { say(`a wall runs through the stair (${end})`); break; }
        if (inn(s.pad, 0.2)) { say(`a wall blocks the stair ${end}`); break; }
      }
      for (const f of furniture) {
        if (boxesHit(f, s.pad)) say(`furniture on the stair ${end}`);
        if (boxesHit(f, s.box)) say(`furniture on the stair`);
      }
      for (const w of st.openings.filter((o) => o.kind === 'window' || o.kind === 'door')) {
        const z = doorway(wallOf(w), w, 0.5);
        if (w.kind === 'door' && z.some((b) => boxesHit(b, s.box))) say(`stair blocks a doorway: ${nameOf(w)}`);
      }
    }
    st.furniture.forEach((f, i) => {
      if (f.kind === 'rug') return;
      const b = furnitureBox(f);
      for (const w of st.walls) for (let t = 0; t <= 1; t += 0.01) {
        const x = w.a.x + (w.b.x - w.a.x) * t, y = w.a.y + (w.b.y - w.a.y) * t;
        if (x > b.x0 + 0.1 && x < b.x1 - 0.1 && y > b.y0 + 0.1 && y < b.y1 - 0.1) { say(`furniture in a wall: ${f.kind}`); break; }
      }
      for (const g of st.furniture.slice(i + 1)) if (g.kind !== 'rug' && boxesHit(b, furnitureBox(g))) say(`furniture overlaps: ${f.kind} and ${g.kind}`);
    });

    // Walk the floor: from the way in, a person must reach every room.
    const b = boxAround(fp);
    const nx = Math.ceil((b.x1 - b.x0) / CELL), ny = Math.ceil((b.y1 - b.y0) / CELL);
    const at = (i: number, j: number): Pt => ({ x: b.x0 + (i + 0.5) * CELL, y: b.y0 + (j + 0.5) * CELL });
    const free = new Uint8Array(nx * ny);
    const walls = st.walls.map((w) => {
      const gaps = doors.filter((o) => o.wallId === w.id).map((o) => [o.offsetFt - o.widthFt / 2, o.offsetFt + o.widthFt / 2] as const);
      return { w, gaps, L: Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1 };
    });
    const solid = [...furniture, ...stairs.map((s) => s.box)];
    const near = (p: Pt) => {
      for (const z of solid) {
        const dx = Math.max(z.x0 - p.x, 0, p.x - z.x1), dy = Math.max(z.y0 - p.y, 0, p.y - z.y1);
        if (Math.hypot(dx, dy) < BODY_FT) return true;
      }
      for (const { w, gaps, L } of walls) {
        const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L;
        const s = (p.x - w.a.x) * ux + (p.y - w.a.y) * uy, off = Math.abs((p.x - w.a.x) * -uy + (p.y - w.a.y) * ux);
        // Solid stretches of the wall between its doorways.
        let from = 0;
        for (const [g0, g1] of [...gaps].sort((m, n) => m[0] - n[0]).concat([[L, L]])) {
          if (g0 > from) {
            const ds = Math.max(from - s, 0, s - g0);
            if (Math.hypot(ds, off) < BODY_FT + 0.1) return true;
          }
          from = g1;
        }
      }
      return false;
    };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = at(i, j); if (pointInPolygon(p, fp) && !near(p)) free[j * nx + i] = 1; }
    const seen = new Uint8Array(nx * ny);
    const queue: number[] = [];
    const seed = (z: Box) => {
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = at(i, j), k = j * nx + i; if (free[k] && !seen[k] && p.x > z.x0 && p.x < z.x1 && p.y > z.y0 && p.y < z.y1) { seen[k] = 1; queue.push(k); } }
    };
    // Start at one place only: an upper floor at its stair, the ground floor at the front door.
    const front = doors.filter((o) => wallOf(o).exterior).sort((p, q) => frame(wallOf(q), q).c.y - frame(wallOf(p), p).c.y)[0];
    const start = floor > 0 ? stairs.find((s) => s.top)?.pad : front && doorway(wallOf(front), front, 2.5).find((z) => pointInPolygon({ x: (z.x0 + z.x1) / 2, y: (z.y0 + z.y1) / 2 }, fp));
    if (!start) return say('no way in');
    seed(start);
    while (queue.length) {
      const k = queue.pop()!, i = k % nx, j = (k - i) / nx;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const a = i + di, c = j + dj, q = c * nx + a;
        if (a >= 0 && a < nx && c >= 0 && c < ny && free[q] && !seen[q]) { seen[q] = 1; queue.push(q); }
      }
    }
    const reached = (test: (p: Pt) => boolean) => { for (let k = 0; k < seen.length; k++) if (seen[k] && test(at(k % nx, Math.floor(k / nx)))) return true; return false; };
    for (const r of st.rooms) if (!reached((p) => roomAt(p) === r)) say(`can't walk to: ${r.name}`);
    for (const s of stairs) if (!s.outside && !reached((p) => p.x > s.pad.x0 && p.x < s.pad.x1 && p.y > s.pad.y0 && p.y < s.pad.y1)) say(`can't walk to the stair ${s.top ? 'top' : 'foot'}`);
    for (const o of doors) if (!doorway(wallOf(o), o, 2).every((z) => !pointInPolygon({ x: (z.x0 + z.x1) / 2, y: (z.y0 + z.y1) / 2 }, fp) || reached((p) => p.x > z.x0 && p.x < z.x1 && p.y > z.y0 && p.y < z.y1))) say(`no room to use the door: ${nameOf(o)}`);
  });
  return issues;
};
