// A compact way to describe a house plan, used by the starting designs.
// Plans are in feet with the FRONT of the house at the bottom of the plan
// (largest y), which is the side the 3D camera looks at first.
import type { TrimTier } from '../estimator/catalog';
import { DEFAULT_SETTINGS } from '../estimator/settings';
import { FURNITURE } from '../model/catalog';
import { roomsFromWalls } from '../model/faces';
import { emptyStory, rectWalls, uid } from '../model/factory';
import type {
  Carport, Design, DoorStyle, Finishes, Furniture, FurnitureKind, LowerCover, Opening, Porch, RoofDesign, RoomType, Stair, Story, Wall, WindowStyle,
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
  /** Doors: the side the door opens toward. */
  swing?: Side;
  /** Doors: the end of the doorway the hinges (or the pocket) are on. */
  hinge?: Side;
}

/**
 * A row of furniture with its back to a wall: the side of the room that wall
 * is on, where the wall is, where the row starts, and the pieces (a number
 * is a gap in feet; [piece, width] sets a width).
 */
export type RunSpec = [wall: Side, at: number, from: number, items: (FurnitureKind | [FurnitureKind, number] | number)[]];

export interface StorySpec {
  /** Outline rectangle [x, y, width, depth]. */
  box: [number, number, number, number];
  walls?: [number, number, number, number][];
  windows?: OpeningSpec[];
  doors?: OpeningSpec[];
  rooms: [string, RoomType, number, number, number, number][];
  porches?: Omit<Porch, 'id'>[];
  cover?: LowerCover;
  /** Furniture against walls. */
  runs?: RunSpec[];
  /** Free-standing furniture: piece, centre x, centre y, rotation. */
  furniture?: [FurnitureKind, number, number, number?][];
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

/** Backs of furniture sit this far off the wall's centre line, feet. */
const WALL_GAP = 0.25;

/** Pieces side by side along a wall: a kitchen run, a bed with nightstands. */
const placeRun = ([wall, at, from, items]: RunSpec): Furniture[] => {
  let cur = from;
  return items.flatMap((it) => {
    if (typeof it === 'number') { cur += it; return []; }
    const [kind, w] = Array.isArray(it) ? it : [it, undefined];
    const wide = w ?? FURNITURE[kind].w, deep = FURNITURE[kind].d;
    const along = cur + wide / 2;
    cur += wide;
    const across = at + (wall === 'back' || wall === 'left' ? 1 : -1) * (WALL_GAP + deep / 2);
    const flat = wall === 'back' || wall === 'front';
    return [{
      id: uid('f'), kind, x: flat ? along : across, y: flat ? across : along,
      rotation: { back: 0, left: 90, front: 180, right: 270 }[wall],
      ...(w ? { w, d: deep } : {}),
    }];
  });
};

/** Turn "swings toward the front, hinged on the left" into the wall's own flips. */
const flips = (w: Wall, o: OpeningSpec): Pick<Opening, 'swingFlip' | 'hingeFlip'> => {
  const u = { x: Math.sign(w.b.x - w.a.x), y: Math.sign(w.b.y - w.a.y) };
  const dir: Record<Side, { x: number; y: number }> = { front: { x: 0, y: 1 }, back: { x: 0, y: -1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };
  const out: Pick<Opening, 'swingFlip' | 'hingeFlip'> = {};
  if (o.swing && dir[o.swing].x * -u.y + dir[o.swing].y * u.x < 0) out.swingFlip = true;
  if (o.hinge && dir[o.hinge].x * u.x + dir[o.hinge].y * u.y > 0) out.hingeFlip = true;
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
      ...(kind === 'door' ? flips(wallFor(o.on), o) : {}),
    });
    st.openings = [...(ss.windows ?? []).map((o) => opening(o, 'window')), ...(ss.doors ?? []).map((o) => opening(o, 'door'))];
    st.rooms = ss.rooms.map(([name, type, x, y, w, h]) => ({ id: uid('room'), name, type, x, y, w, h }));
    st.furniture = [
      ...(ss.runs ?? []).flatMap(placeRun),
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
