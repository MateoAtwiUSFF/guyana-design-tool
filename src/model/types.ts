import type { CatalogItem, SpecSlot, TrimTier } from '../estimator/catalog';
import type { ScopeId } from '../estimator/estimate';

// The building a user draws. Every length is in FEET, measured on the plan
// (x to the east, y to the north). Story 0 is the ground floor.

export interface Pt {
  x: number;
  y: number;
}

export interface Wall {
  id: string;
  a: Pt;
  b: Pt;
  /** Exterior walls get siding outside and count toward the building outline. */
  exterior: boolean;
  /** Advanced mode: a different outside finish on this wall (catalog id). */
  siding?: string;
  /** Inside walls only: a knee wall (part height), this tall in feet. Unset = full height. */
  heightFt?: number;
}

export type OpeningKind = 'window' | 'door';

/** How a window opens / looks. Demerara = the Guyanese sloping louvred hood. */
export type WindowStyle = 'sliding' | 'casement' | 'jalousie' | 'demerara' | 'fixed';
export type DoorStyle = 'single' | 'double' | 'french' | 'pocket' | 'barn' | 'bifold' | 'sliding' | 'cased' | 'arched';

export interface Opening {
  id: string;
  wallId: string;
  kind: OpeningKind;
  /** Distance along the wall, from wall end `a` to the CENTER of the opening. */
  offsetFt: number;
  widthFt: number;
  heightFt: number;
  /** Height of the bottom of the opening above the floor. 0 for doors. */
  sillFt: number;
  /** Window or door style. Default: sliding window, single door. */
  style?: WindowStyle | DoorStyle;
  /** Doors: swing to the other side of the wall (the wall's right-hand side). */
  swingFlip?: boolean;
  /** Single doors: hinge at the wall's `b` end instead of the `a` end. */
  hingeFlip?: boolean;
}

export type RoomType = 'bedroom' | 'bathroom' | 'kitchen' | 'living' | 'dining' | 'laundry' | 'garage' | 'other';

/** Advanced mode: materials chosen for one room's surfaces (catalog ids). */
export interface RoomFinishes {
  flooring?: string;
  wallFinish?: string;
  ceiling?: string;
}

/**
 * A labelled room. Drawn rooms are rectangles; rooms found automatically
 * from the walls (simple mode) also carry their exact outline in `poly`,
 * with x, y, w, h as its bounding box.
 */
export interface Room {
  id: string;
  name: string;
  type: RoomType;
  x: number;
  y: number;
  w: number;
  h: number;
  poly?: Pt[];
  /** Created from the walls; follows them as they change. */
  auto?: boolean;
  finishes?: RoomFinishes;
}

export type FurnitureKind =
  // Kitchen
  | 'counter' | 'kitchenSink' | 'stove' | 'fridge' | 'island' | 'upperCabinet' | 'pantry' | 'dishwasher' | 'microwave'
  // Bathroom
  | 'toilet' | 'sink' | 'vanity' | 'doubleVanity' | 'shower' | 'bathtub' | 'waterHeater'
  // Bedroom
  | 'bed' | 'kingBed' | 'doubleBed' | 'singleBed' | 'bunkBed' | 'crib' | 'nightstand' | 'dresser' | 'wardrobe' | 'desk' | 'chair'
  // Living
  | 'sofa' | 'loveseat' | 'cornerSofa' | 'armchair' | 'coffeeTable' | 'tvUnit' | 'bookshelf' | 'rug' | 'plant' | 'hammock' | 'rockingChair'
  // Dining
  | 'table' | 'dining4' | 'dining6' | 'roundTable'
  // Laundry
  | 'washer' | 'dryer' | 'laundryTub';

export interface Furniture {
  id: string;
  kind: FurnitureKind;
  x: number;
  y: number;
  /**
   * Degrees, counter-clockwise. At 0 the back of the piece (bed head,
   * toilet cistern, sofa back) faces the top of the plan.
   */
  rotation: number;
  /** Size if changed from the catalogue, feet. */
  w?: number;
  d?: number;
}

/**
 * What goes on the part of a floor that the floor above does not cover.
 * roof: a lean-to sloping away from the upper floor (flat if the main roof
 * is flat); deck: a walkable deck with a railing.
 */
export interface LowerCover {
  kind: 'roof' | 'deck';
  /** Lean-to pitch, inches per 12. */
  pitch: number;
}

/**
 * A gallery, porch or balcony: an open platform beside the house at this
 * floor's level, with its own roof, railing and columns. Not counted as
 * floor area.
 */
export interface Porch {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /**
   * gable: a small gable roof over the porch (ridge out from the house);
   * main: the house's main roof carries on over it (top floor only);
   * lean-to: slopes down away from the house; flat; none = open to the sky.
   */
  roof: 'gable' | 'main' | 'lean-to' | 'flat' | 'none';
  /** Lean-to pitch, inches per 12. */
  pitch: number;
  railing: boolean;
}

export interface Story {
  id: string;
  walls: Wall[];
  openings: Opening[];
  rooms: Room[];
  furniture: Furniture[];
  /** Only used where the floor above is smaller. Default: roof, 3/12. */
  cover?: LowerCover;
  /** Galleries, porches and balconies at this floor's level. */
  porches?: Porch[];
}

export type Dir = 'n' | 's' | 'e' | 'w';

/**
 * A straight stair. `x, y` is the centre of its TOP step's edge on the plan;
 * it runs down in direction `dir` (n = toward smaller y on the plan).
 * from = -1: from the ground up to floor 1 (a raised house or porch);
 * from = i: from floor i+1 up to floor i+2 (inside).
 */
export interface Stair {
  id: string;
  x: number;
  y: number;
  widthFt: number;
  dir: Dir;
  from: number;
  /** Starts at the ground instead of at floor from+1 (an outside stair up to an upper gallery). */
  fromGround?: boolean;
  /** straight (default) or U-shaped with a landing. */
  shape?: 'straight' | 'u';
  /** U-shaped: which side the lower flight is on, facing down the stair. */
  turn?: 'left' | 'right';
  /** Tread depth, feet (default 10 in). Sets how long the stair is. */
  treadFt?: number;
}

/** A carport: a roof on steel posts at ground level. */
export interface Carport {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** shed = a mono-slope roof: one plane, high along one side. */
export type RoofType = 'gable' | 'hip' | 'flat' | 'shed';

/** A side of the house on the plan: front is the bottom (largest y). */
export type PlanSide = 'front' | 'back' | 'left' | 'right';

export interface RoofDesign {
  type: RoofType;
  /** Rise in inches per 12 inches of run (gable and hip). */
  pitch: number;
  /** Eave/rake overhang, feet (gable and hip; the default for each side of a mono-slope). */
  overhangFt: number;
  /** Mono-slope: the high side. Default: back. */
  highSide?: PlanSide;
  /** Mono-slope: overhang on each side, feet (missing sides use overhangFt). */
  overhangs?: Partial<Record<PlanSide, number>>;
  /** Parapet height above the roof deck, feet (flat). */
  parapetFt: number;
  /** Which plan axis the ridge runs along (gable). 'auto' = the longer side. */
  ridgeAxis: 'auto' | 'x' | 'y';
}

export type FoundationType = 'slab' | 'raised';

export interface Finishes {
  /** id of a siding option in settings.finishes.siding */
  siding: string;
  sidingColor: string;
  /** id of a roofing option in settings.finishes.roofing */
  roofing: string;
  roofColor: string;
  trimColor: string;
}

export interface Design {
  id: string;
  name: string;
  stories: Story[];
  /** Floor-to-ceiling wall height per story, feet. */
  wallHeightFt: number;
  foundation: FoundationType;
  roof: RoofDesign;
  finishes: Finishes;
  /** Decorative fretwork on galleries, eaves and over doors (classic style). */
  fretwork?: boolean;
  /** Trim level and (advanced) material choices for the whole house. */
  specs?: DesignSpecs;
  /** Advanced mode: materials the user added, with their own prices. */
  customMaterials?: CatalogItem[];
  stairs?: Stair[];
  carports?: Carport[];
  /** The land the house sits on (advanced mode). Without it, the site plan uses an automatic boundary. */
  site?: SiteDesign;
  /** Concrete the user drew: columns, beams, outside slabs, footings, turndowns. */
  concrete?: ConcreteDesign;
  /** The id of this design's saved copy in the signed-in user's account. */
  cloudId?: string;
  updatedAt: string;
}

/** The lot, drawn by the user. */
/** Square reinforced concrete column, from the ground up. */
export interface ConcreteColumn {
  id: string;
  x: number;
  y: number;
  /** Side of the square section, inches. */
  sizeIn: number;
  /** Height above the ground, feet. */
  heightFt: number;
}

/** Reinforced concrete beam between two plan points. */
export interface ConcreteBeam {
  id: string;
  a: Pt;
  b: Pt;
  widthIn: number;
  depthIn: number;
  /** Height of the beam's top above the ground, feet. */
  topFt: number;
}

/** A concrete slab on the ground outside the house (patio, path, driveway, tank stand). */
export interface ConcreteSlab {
  id: string;
  pts: Pt[];
  thicknessIn: number;
}

/** Square pad footing under a point (a column or a post). */
export interface Footing {
  id: string;
  x: number;
  y: number;
  sizeFt: number;
  depthIn: number;
}

/** Turndown (thickened edge) footing run along the edge of a slab. */
export interface Turndown {
  id: string;
  a: Pt;
  b: Pt;
  widthIn: number;
  depthIn: number;
}

export interface ConcreteDesign {
  columns: ConcreteColumn[];
  beams: ConcreteBeam[];
  slabs: ConcreteSlab[];
  footings: Footing[];
  turndowns: Turndown[];
}

export interface SiteDesign {
  /** Lot corners in plan feet, in order around the lot. */
  boundary: Pt[];
}

export type DesignSpecs = { trim: TrimTier; /** Parts of the job left out (advanced mode). */ exclude?: ScopeId[] } & Partial<Record<SpecSlot, string>>;
