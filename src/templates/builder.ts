import { stairGeometry } from '../model/levels';
// A compact way to describe a house plan, used by the starting designs.
// Plans are in feet with the FRONT of the house at the bottom of the plan
// (largest y), which is the side the 3D camera looks at first.
import type { TrimTier } from '../estimator/catalog';
import { DEFAULT_SETTINGS } from '../estimator/settings';
import { FURNITURE } from '../model/catalog';
import { roomsFromWalls } from '../model/faces';
import { emptyStory, rectWalls, uid } from '../model/factory';
import type {
  Carport, Design, DoorStyle, Finishes, Furniture, FurnitureKind, LowerCover, Opening, Porch, RoofDesign, Room, RoomType, Stair, Story, Wall, WindowStyle,
} from '../model/types';

export type Side = 'front' | 'back' | 'left' | 'right';

export interface OpeningSpec {
  /** An outline side, or the index of an interior wall in `walls`. */
  on: Side | number;
  /** Position of the opening's centre: x for front/back and horizontal walls, y otherwise. */
  at: number;
  w: number;
  h?: number;
  sill?: number;
  style?: WindowStyle | DoorStyle;
}

export interface StorySpec {
  /** Outline rectangle [x, y, width, depth]. */
  box: [number, number, number, number];
  walls?: [number, number, number, number][];
  windows?: OpeningSpec[];
  doors?: OpeningSpec[];
  rooms: [string, RoomType, number, number, number, number][];
  porches?: Omit<Porch, 'id'>[];
  cover?: LowerCover;
  /** Extra furniture beyond the automatic staging. */
  furniture?: [FurnitureKind, number, number, number?][];
  /** Skip automatic furniture in rooms with these names. */
  noStage?: string[];
}

export interface DesignSpec {
  name: string;
  foundation: Design['foundation'];
  roof: RoofDesign;
  finishes: Finishes;
  fretwork?: boolean;
  trim?: TrimTier;
  stories: StorySpec[];
  stairs?: Omit<Stair, 'id'>[];
  carports?: Omit<Carport, 'id'>[];
}

const sideIndex: Record<Side, number> = { back: 0, right: 1, front: 2, left: 3 };

const offsetOn = (w: Wall, at: number): number => {
  const horizontal = Math.abs(w.b.y - w.a.y) < 1e-6;
  return Math.abs(at - (horizontal ? w.a.x : w.a.y));
};

/** Furniture placed automatically so every room looks lived-in. */
interface Box { x0: number; y0: number; x1: number; y1: number }
const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/** Where each door swings (both sides of its wall), so furniture stays clear of it. */
const doorZones = (st: Story): Box[] =>
  st.openings.filter((o) => o.kind === 'door').flatMap((o) => {
    const w = st.walls.find((x) => x.id === o.wallId);
    if (!w) return [];
    const L = Math.hypot(w.b.x - w.a.x, w.b.y - w.a.y) || 1;
    const ux = (w.b.x - w.a.x) / L, uy = (w.b.y - w.a.y) / L;
    const pts = [-1, 1].flatMap((side) => [o.offsetFt - o.widthFt / 2 - 0.3, o.offsetFt + o.widthFt / 2 + 0.3].map((t) => ({
      x: w.a.x + ux * t - uy * side * (o.widthFt + 0.3), y: w.a.y + uy * t + ux * side * (o.widthFt + 0.3),
    })));
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    return [{ x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) }];
  });

/** Stairs that start or land on this floor, so furniture keeps off them. */
const stairZones = (spec: DesignSpec, si: number): Box[] =>
  (spec.stairs ?? [])
    .filter((s) => (s.from < 0 ? si === 0 : s.from === si || s.from + 1 === si))
    .map((s) => {
      const r = stairGeometry({ foundation: spec.foundation, wallHeightFt: DEFAULT_SETTINGS.framing.defaultWallHeightFt }, { ...s, id: '' }).rect;
      return { x0: r.x - 0.5, y0: r.y - 0.5, x1: r.x + r.w + 0.5, y1: r.y + r.h + 0.5 };
    });

const stage = (r: Room, blocked: Box[], walls: Wall[]): Furniture[] => {
  const out: Furniture[] = [];
  const inRoom = (b: Box) => b.x0 >= r.x + 0.15 && b.y0 >= r.y + 0.15 && b.x1 <= r.x + r.w - 0.15 && b.y1 <= r.y + r.h - 0.15;
  const boxOf = (kind: FurnitureKind, x: number, y: number, rot: number): Box => {
    const f = FURNITURE[kind];
    const [w, d] = rot % 180 === 0 ? [f.w, f.d] : [f.d, f.w];
    return { x0: x - w / 2, y0: y - d / 2, x1: x + w / 2, y1: y + d / 2 };
  };
  /** Try each spot in order; place at the first one inside the room and clear of doors and furniture. */
  const place = (kind: FurnitureKind, spots: [number, number, number][]) => {
    for (const [x, y, rot] of spots) {
      const b = boxOf(kind, x, y, rot);
      if (!inRoom(b) || blocked.some((z) => overlaps(z, b))) continue;
      out.push({ id: uid('f'), kind, x, y, rotation: rot });
      blocked.push(b);
      return true;
    }
    return false;
  };
  const { x, y, w, h } = r;
  const cx = x + w / 2, cy = y + h / 2;
  /** Is there a real wall along this point of the room's edge (not an open side)? */
  const wallAt = (px: number, py: number) =>
    walls.some((wl) => {
      const L = Math.hypot(wl.b.x - wl.a.x, wl.b.y - wl.a.y) || 1;
      const t = ((px - wl.a.x) * (wl.b.x - wl.a.x) + (py - wl.a.y) * (wl.b.y - wl.a.y)) / (L * L);
      if (t < 0 || t > 1) return false;
      return Math.hypot(wl.a.x + t * (wl.b.x - wl.a.x) - px, wl.a.y + t * (wl.b.y - wl.a.y) - py) < 0.4;
    });
  /** Spots against real walls: top, bottom, left, right, at the middle and both ends. */
  const alongWalls = (kind: FurnitureKind): [number, number, number][] => {
    const f = FURNITURE[kind];
    const m = f.d / 2 + 0.2;
    const res: [number, number, number][] = [];
    for (const t of [0.5, 0.2, 0.8]) {
      if (wallAt(x + w * t, y)) res.push([x + w * t, y + m, 0]);
      if (wallAt(x + w * t, y + h)) res.push([x + w * t, y + h - m, 180]);
      if (wallAt(x, y + h * t)) res.push([x + m, y + h * t, 90]);
      if (wallAt(x + w, y + h * t)) res.push([x + w - m, y + h * t, 270]);
    }
    return res;
  };
  /** Spots at either end of an already placed piece, on the same wall. */
  const beside = (anchor: Furniture | undefined, kind: FurnitureKind): [number, number, number][] => {
    if (!anchor) return [];
    const a = FURNITURE[anchor.kind], f = FURNITURE[kind];
    const gap = a.w / 2 + f.w / 2 + 0.1;
    const shift = (a.d - f.d) / 2; // keep the backs against the same wall
    const res: [number, number, number][] = [];
    const rot = anchor.rotation;
    if (rot % 180 === 0) {
      const back = anchor.y < cy ? -shift : shift;
      res.push([anchor.x + gap, anchor.y + back, rot], [anchor.x - gap, anchor.y + back, rot]);
    } else {
      const back = anchor.x < cx ? -shift : shift;
      res.push([anchor.x + back, anchor.y + gap, rot], [anchor.x + back, anchor.y - gap, rot]);
    }
    return res;
  };
  /**
   * Place several pieces side by side along one real wall, as a single run
   * (a kitchen: fridge, counter, stove). All or nothing.
   */
  const placeRun = (kinds: FurnitureKind[]) => {
    const fs = kinds.map((k) => FURNITURE[k]);
    const len = fs.reduce((a, f) => a + f.w, 0) + 0.1 * (fs.length - 1);
    for (const t of [0.5, 0.3, 0.7, 0.15, 0.85]) {
      for (const side of ['top', 'bottom', 'left', 'right'] as const) {
        const horiz = side === 'top' || side === 'bottom';
        const span = horiz ? w : h;
        if (len > span - 0.3) continue;
        const mid = Math.min(Math.max((horiz ? x : y) + span * t, (horiz ? x : y) + len / 2 + 0.15), (horiz ? x + w : y + h) - len / 2 - 0.15);
        const edge = side === 'top' ? y : side === 'bottom' ? y + h : side === 'left' ? x : x + w;
        const at = (s0: number) => (horiz ? wallAt(s0, edge) : wallAt(edge, s0));
        if (![mid - len / 2 + 0.2, mid, mid + len / 2 - 0.2].every(at)) continue;
        const inward = side === 'top' || side === 'left' ? 1 : -1;
        let cur = mid - len / 2;
        const spots = fs.map((f) => {
          const along = cur + f.w / 2;
          cur += f.w + 0.1;
          const across = edge + inward * (f.d / 2 + 0.2);
          const rot = side === 'top' ? 0 : side === 'bottom' ? 180 : side === 'left' ? 90 : 270;
          return (horiz ? [along, across, rot] : [across, along, rot]) as [number, number, number];
        });
        const boxes = spots.map(([px, py, rot], i) => boxOf(kinds[i]!, px, py, rot));
        if (!boxes.every((b) => inRoom(b) && !blocked.some((z) => overlaps(z, b)))) continue;
        spots.forEach(([px, py, rot], i) => out.push({ id: uid('f'), kind: kinds[i]!, x: px, y: py, rotation: rot }));
        blocked.push(...boxes);
        return true;
      }
    }
    return false;
  };
  const corners = (kind: FurnitureKind): [number, number, number][] => {
    const f = FURNITURE[kind];
    const a = f.w / 2 + 0.2, b = f.d / 2 + 0.2;
    return [[x + a, y + b, 0], [x + w - a, y + b, 0], [x + a, y + h - b, 180], [x + w - a, y + h - b, 180]];
  };
  switch (r.type) {
    case 'bedroom': {
      place('bed', alongWalls('bed'));
      const bed = out.find((f) => f.kind === 'bed');
      if (bed && Math.min(w, h) >= 10) for (const n of beside(bed, 'nightstand')) place('nightstand', [n]);
      if (w >= 10 && h >= 10) place('wardrobe', corners('wardrobe'));
      break;
    }
    case 'bathroom':
      place('toilet', corners('toilet'));
      if (w >= 4 && h >= 5) place('shower', corners('shower'));
      place('sink', corners('sink'));
      break;
    case 'kitchen': {
      if (placeRun(['fridge', 'counter', 'kitchenSink', 'stove'])) break;
      if (placeRun(['fridge', 'counter', 'stove'])) break;
      if (placeRun(['fridge', 'counter'])) { place('stove', alongWalls('stove')); break; }
      place('counter', alongWalls('counter'));
      const counter = out.find((f) => f.kind === 'counter');
      place('stove', [...beside(counter, 'stove'), ...alongWalls('stove')]);
      place('fridge', [...beside(counter, 'fridge'), ...corners('fridge')]);
      break;
    }
    case 'living': {
      place('sofa', alongWalls('sofa'));
      const sofa = out.find((f) => f.kind === 'sofa');
      if (sofa) {
        // Coffee table in front of the sofa, turned the same way.
        const a = (-sofa.rotation * Math.PI) / 180, gap = FURNITURE.sofa.d / 2 + 1.5 + FURNITURE.coffeeTable.d / 2;
        place('coffeeTable', [[sofa.x - Math.sin(a) * gap, sofa.y + Math.cos(a) * gap, sofa.rotation]]);
      }
      break;
    }
    case 'dining':
      if (!place('dining6', [[cx, cy, 0], [cx, cy, 90]]) && !place('dining4', [[cx, cy, 0]])) place('table', [[cx, cy, 0], [cx, cy, 90]]);
      break;
    case 'laundry':
      if (!placeRun(['washer', 'dryer', 'laundryTub'])) placeRun(['washer', 'dryer']);
      break;
  }
  return out;
};

export const buildDesign = (spec: DesignSpec, id: string): Design => {
  const stories: Story[] = spec.stories.map((ss, si) => {
    const st = emptyStory();
    const [bx, by, bw, bh] = ss.box;
    const outline = rectWalls(bx, by, bw, bh);
    const inner: Wall[] = (ss.walls ?? []).map(([x1, y1, x2, y2]) => ({ id: uid('wall'), a: { x: x1, y: y1 }, b: { x: x2, y: y2 }, exterior: false }));
    st.walls = [...outline, ...inner];
    const wallFor = (on: Side | number) => (typeof on === 'number' ? inner[on]! : outline[sideIndex[on]]!);
    const opening = (o: OpeningSpec, kind: 'window' | 'door'): Opening => ({
      id: uid('op'),
      wallId: wallFor(o.on).id,
      kind,
      offsetFt: offsetOn(wallFor(o.on), o.at),
      widthFt: o.w,
      heightFt: o.h ?? (kind === 'window' ? 4 : 6.83),
      sillFt: o.sill ?? (kind === 'window' ? 3 : 0),
      ...(o.style ? { style: o.style } : {}),
    });
    st.openings = [...(ss.windows ?? []).map((o) => opening(o, 'window')), ...(ss.doors ?? []).map((o) => opening(o, 'door'))];
    st.rooms = ss.rooms.map(([name, type, x, y, w, h]) => ({ id: uid('room'), name, type, x, y, w, h }));
    st.furniture = [
      ...((blocked) => st.rooms.filter((r) => !(ss.noStage ?? []).includes(r.name)).flatMap((r) => stage(r, blocked, st.walls)))([...doorZones(st), ...stairZones(spec, si)]),
      ...(ss.furniture ?? []).map(([kind, x, y, rot]) => ({ id: uid('f'), kind, x, y, rotation: rot ?? 0 })),
    ];
    if (ss.porches) st.porches = ss.porches.map((p) => ({ ...p, id: uid('porch') }));
    if (ss.cover) st.cover = ss.cover;
    // Rooms come from the walls; open-plan spaces become combined rooms ("Kitchen/Living").
    return roomsFromWalls(st);
  });
  return {
    id,
    name: spec.name,
    stories,
    wallHeightFt: DEFAULT_SETTINGS.framing.defaultWallHeightFt,
    foundation: spec.foundation,
    roof: spec.roof,
    finishes: spec.finishes,
    ...(spec.fretwork ? { fretwork: true } : {}),
    specs: { trim: spec.trim ?? 'comfortable' },
    stairs: (spec.stairs ?? []).map((s) => ({ ...s, id: uid('stair') })),
    carports: (spec.carports ?? []).map((c) => ({ ...c, id: uid('carport') })),
    updatedAt: new Date().toISOString(),
  };
};

/** Mirror a plan front-to-back (the front becomes the back). */
export const flipStorySpec = (s: StorySpec, depth: number): StorySpec => {
  const fy = (y: number) => depth - y;
  const flipSide = (o: OpeningSpec): OpeningSpec => {
    if (typeof o.on === 'number') {
      const [, y1, , y2] = s.walls![o.on]!;
      const vertical = Math.abs(y2 - y1) > 1e-6;
      return vertical ? { ...o, at: fy(o.at) } : o;
    }
    if (o.on === 'front') return { ...o, on: 'back' };
    if (o.on === 'back') return { ...o, on: 'front' };
    return { ...o, at: fy(o.at) };
  };
  return {
    ...s,
    walls: s.walls?.map(([x1, y1, x2, y2]) => [x1, fy(y1), x2, fy(y2)]),
    windows: s.windows?.map(flipSide),
    doors: s.doors?.map(flipSide),
    rooms: s.rooms.map(([n, t, x, y, w, h]) => [n, t, x, fy(y + h), w, h]),
    porches: s.porches?.map((p) => ({ ...p, y: fy(p.y + p.h) })),
    furniture: s.furniture?.map(([k, x, y, r]) => [k, x, fy(y), r]),
  };
};
