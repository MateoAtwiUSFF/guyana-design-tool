// Simple mode: find the enclosed spaces the walls make, turn them into
// rooms, and work out which walls are outside walls.
import { ROOM_TYPES } from './catalog';
import { dist, pointInPolygon, polygonArea, roomCenter, roomPolygon } from './geometry';
import { uid } from './factory';
import type { Pt, Room, RoomType, Story, Wall } from './types';

const KEY = (p: Pt) => `${Math.round(p.x * 50)},${Math.round(p.y * 50)}`;
const EPS = 0.05;

/** Parameter t (0..1) where p lies on segment a-b, or null if it is not on it. */
const onSegment = (p: Pt, a: Pt, b: Pt): number | null => {
  const L2 = (b.x - a.x) ** 2 + (b.y - a.y) ** 2;
  if (L2 < 1e-9) return null;
  const t = ((p.x - a.x) * (b.x - a.x) + (p.y - a.y) * (b.y - a.y)) / L2;
  if (t <= 1e-6 || t >= 1 - 1e-6) return null;
  const q = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
  return dist(p, q) < EPS ? t : null;
};

/** Crossing point parameter on a-b of segments a-b and c-d, or null. */
const crossing = (a: Pt, b: Pt, c: Pt, d: Pt): number | null => {
  const r = { x: b.x - a.x, y: b.y - a.y }, s = { x: d.x - c.x, y: d.y - c.y };
  const den = r.x * s.y - r.y * s.x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / den;
  const u = ((c.x - a.x) * r.y - (c.y - a.y) * r.x) / den;
  return t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6 ? t : null;
};

/**
 * The bounded faces (enclosed spaces) of the wall layout, as polygons.
 * Walls are split where they meet or cross, then faces are traced around
 * the resulting planar graph.
 */
export const findFaces = (allWalls: ReadonlyArray<Pick<Wall, 'a' | 'b' | 'heightFt'>>): Pt[][] => {
  // Knee walls are open above: they never close off a room.
  const walls = allWalls.filter((w) => w.heightFt == null);
  const nodes = new Map<string, Pt>();
  const adj = new Map<string, Set<string>>();
  const link = (p: Pt, q: Pt) => {
    const kp = KEY(p), kq = KEY(q);
    if (kp === kq) return;
    if (!nodes.has(kp)) nodes.set(kp, p);
    if (!nodes.has(kq)) nodes.set(kq, q);
    if (!adj.has(kp)) adj.set(kp, new Set());
    if (!adj.has(kq)) adj.set(kq, new Set());
    adj.get(kp)!.add(kq);
    adj.get(kq)!.add(kp);
  };
  for (const w of walls) {
    const ts = [0, 1];
    for (const o of walls) {
      if (o === w) continue;
      for (const p of [o.a, o.b]) {
        const t = onSegment(p, w.a, w.b);
        if (t != null) ts.push(t);
      }
      const t = crossing(w.a, w.b, o.a, o.b);
      if (t != null) ts.push(t);
    }
    ts.sort((x, y) => x - y);
    const pts = ts.map((t) => ({ x: w.a.x + t * (w.b.x - w.a.x), y: w.a.y + t * (w.b.y - w.a.y) }));
    for (let i = 0; i < pts.length - 1; i++) link(pts[i]!, pts[i + 1]!);
  }
  // Neighbours of each node, sorted by angle.
  const sorted = new Map<string, string[]>();
  for (const [k, set] of adj) {
    const p = nodes.get(k)!;
    sorted.set(k, [...set].sort((a, b) => {
      const pa = nodes.get(a)!, pb = nodes.get(b)!;
      return Math.atan2(pa.y - p.y, pa.x - p.x) - Math.atan2(pb.y - p.y, pb.x - p.x);
    }));
  }
  const used = new Set<string>();
  const faces: Pt[][] = [];
  for (const [u, nbrs] of sorted) {
    for (const v of nbrs) {
      if (used.has(`${u}>${v}`)) continue;
      const poly: Pt[] = [];
      let a = u, b = v, guard = 0;
      while (!used.has(`${a}>${b}`) && guard++ < 10000) {
        used.add(`${a}>${b}`);
        poly.push(nodes.get(a)!);
        // Turn to the next edge around b: the neighbour just before a.
        const around = sorted.get(b)!;
        const i = around.indexOf(a);
        const c = around[(i - 1 + around.length) % around.length]!;
        a = b;
        b = c;
      }
      // Signed area in plan coordinates (y down): bounded faces come out positive.
      let s2 = 0;
      for (let i = 0; i < poly.length; i++) {
        const p = poly[i]!, q = poly[(i + 1) % poly.length]!;
        s2 += p.x * q.y - q.x * p.y;
      }
      if (s2 / 2 > 4) faces.push(poly);
    }
  }
  return faces;
};

/**
 * A wall is outside when, along most of its length, one side is inside an
 * enclosed space and the other is not. Walls with enclosed space on both
 * sides are inside walls. Before any space is closed, every wall is an
 * outside wall (the user is still drawing the outline).
 */
export const classifyWalls = (walls: Wall[], faces: Pt[][]): Wall[] => {
  if (!faces.length) return walls.map((w) => (w.heightFt != null ? { ...w, exterior: false } : w.exterior ? w : { ...w, exterior: true }));
  const inside = (p: Pt) => faces.some((f) => pointInPolygon(p, f));
  return walls.map((w) => {
    // Knee walls stay inside walls wherever they stand.
    if (w.heightFt != null) return w.exterior ? { ...w, exterior: false } : w;
    const L = dist(w.a, w.b);
    const n = Math.max(1, Math.round(L / 2));
    const ux = (w.b.x - w.a.x) / (L || 1), uy = (w.b.y - w.a.y) / (L || 1);
    let ext = 0, int = 0;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const c = { x: w.a.x + (w.b.x - w.a.x) * t, y: w.a.y + (w.b.y - w.a.y) * t };
      const l = inside({ x: c.x - uy * 0.3, y: c.y + ux * 0.3 });
      const r = inside({ x: c.x + uy * 0.3, y: c.y - ux * 0.3 });
      if (l && r) int++;
      else ext++;
    }
    const exterior = ext >= int;
    return exterior === w.exterior ? w : { ...w, exterior };
  });
};

const boundsRect = (poly: Pt[]) => {
  const xs = poly.map((p) => p.x), ys = poly.map((p) => p.y);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
};

/** Guess a room type for a new space from its size and shape. */
const guessType = (poly: Pt[], existing: Room[]): RoomType => {
  const area = polygonArea(poly);
  if (isPassage(poly)) return 'other';
  if (area <= 70) return 'bathroom';
  if (!existing.some((r) => r.type === 'living')) return 'living';
  if (!existing.some((r) => r.type === 'kitchen') && area < 160) return 'kitchen';
  return 'bedroom';
};

/** Long and narrow (average width under about 5 ft): a passage, not a room. */
const isPassage = (poly: Pt[]) => {
  const per = poly.reduce((acc, p, i) => acc + dist(p, poly[(i + 1) % poly.length]!), 0);
  const b = boundsRect(poly);
  return Math.min(b.w, b.h) < 5.5 || polygonArea(poly) / per < 2.6;
};

const nameFor = (type: RoomType, poly: Pt[], existing: Room[]) => {
  if (type === 'other' && isPassage(poly)) return 'Passage';
  const n = existing.filter((r) => r.type === type).length + 1;
  return `${ROOM_TYPES[type].label}${n > 1 ? ` ${n}` : ''}`;
};

/** When one space holds several rooms, the one whose type matters most for cost leads. */
const TYPE_PRIORITY: RoomType[] = ['kitchen', 'bathroom', 'bedroom', 'living', 'dining', 'laundry', 'garage', 'other'];

/** "Kitchen/Living" for an open-plan space holding a kitchen and a living room. */
export const combinedName = (types: RoomType[]): string =>
  [...new Set(types.some((t) => t !== 'other') ? types.filter((t) => t !== 'other') : types)].sort((a, b) => TYPE_PRIORITY.indexOf(a) - TYPE_PRIORITY.indexOf(b)).map((t) => ROOM_TYPES[t].label).join('/');

/**
 * Rooms always follow the walls: every enclosed space is exactly one room.
 * A space keeps the name, type and materials of the room that was in it; a
 * space holding several rooms becomes one combined room ("Kitchen/Living");
 * a new space gets a guessed type; rooms whose space is gone disappear.
 */
export const syncRooms = (rooms: Room[], faces: Pt[][]): Room[] => {
  const out: Room[] = [];
  const used = new Set<string>();
  // Smallest spaces first, so a walled room inside a bigger open space keeps its own room.
  const ordered = [...faces].sort((a, b) => polygonArea(a) - polygonArea(b));
  for (const poly of ordered) {
    if (polygonArea(poly) < 15) continue;
    const inside = rooms.filter((r) => !used.has(r.id) && pointInPolygon(roomCenter(r), poly));
    inside.forEach((r) => used.add(r.id));
    const shape = { poly, ...boundsRect(poly), auto: true as const };
    if (inside.length === 1) {
      out.push({ ...inside[0]!, ...shape });
    } else if (inside.length > 1) {
      const lead = [...inside].sort((a, b) => TYPE_PRIORITY.indexOf(a.type) - TYPE_PRIORITY.indexOf(b.type))[0]!;
      const types = inside.map((r) => r.type);
      const name = new Set(types).size > 1 ? combinedName(types) : lead.name;
      out.push({ ...lead, name, ...shape });
    } else {
      const type = guessType(poly, [...rooms, ...out]);
      out.push({ id: uid('room'), name: nameFor(type, poly, out), type, ...shape });
    }
  }
  return out;
};

/** Rooms from the walls of a story (keeps rooms as they are while nothing is enclosed yet). */
export const roomsFromWalls = (story: Story): Story => {
  const faces = findFaces(story.walls);
  return faces.length ? { ...story, rooms: syncRooms(story.rooms, faces) } : story;
};

/** Apply the simple-mode rules to a story after its walls change. */
export const applySimpleRules = (story: Story): Story => {
  const faces = findFaces(story.walls);
  const walls = classifyWalls(story.walls, faces);
  const rooms = faces.length ? syncRooms(story.rooms, faces) : story.rooms;
  return { ...story, walls, rooms };
};

export { roomPolygon };
