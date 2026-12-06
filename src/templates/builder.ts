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
const stage = (r: Room): Furniture[] => {
  const out: Furniture[] = [];
  const add = (kind: FurnitureKind, x: number, y: number, rotation = 0) => out.push({ id: uid('f'), kind, x, y, rotation });
  const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
  switch (r.type) {
    case 'bedroom':
      add('bed', cx, cy + 0.5);
      if (r.w >= 10) add('wardrobe', r.x + 2.3, r.y + 1.2);
      break;
    case 'bathroom':
      add('toilet', r.x + 1, r.y + 1.4);
      if (r.w >= 4 && r.h >= 5) add('shower', r.x + r.w - 1.6, r.y + r.h - 1.6);
      add('sink', r.x + r.w - 1.1, r.y + 1);
      break;
    case 'kitchen': {
      const len = Math.min(FURNITURE.counter.w, r.w - 3);
      if (len >= 4) add('counter', r.x + 0.5 + len / 2, r.y + 1.1);
      add('stove', Math.min(r.x + len + 1.8, r.x + r.w - 1.4), r.y + 1.2);
      add('fridge', r.x + r.w - 1.4, r.y + r.h - 1.4);
      break;
    }
    case 'living':
      add('sofa', cx, r.y + r.h - 2.2);
      break;
    case 'dining':
      add('table', cx, cy);
      break;
  }
  return out;
};

export const buildDesign = (spec: DesignSpec, id: string): Design => {
  const stories: Story[] = spec.stories.map((ss) => {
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
      ...st.rooms.filter((r) => !(ss.noStage ?? []).includes(r.name)).flatMap(stage),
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
