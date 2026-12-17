// Sizes and colours for things placed on the plan.
import type { FurnitureKind, RoomType } from './types';

export type FurnitureGroup = 'kitchen' | 'bathroom' | 'bedroom' | 'living' | 'dining' | 'laundry';

export const FURNITURE_GROUPS: { id: FurnitureGroup; label: string }[] = [
  { id: 'kitchen', label: 'Kitchen' },
  { id: 'bathroom', label: 'Bathroom' },
  { id: 'bedroom', label: 'Bedroom' },
  { id: 'living', label: 'Living' },
  { id: 'dining', label: 'Dining' },
  { id: 'laundry', label: 'Laundry' },
];

export interface FurnitureSpec {
  label: string;
  group: FurnitureGroup;
  /** Width (side to side), depth (front to back) and height, feet. */
  w: number;
  d: number;
  h: number;
  /** Height of the underside above the floor (wall cupboards), feet. */
  z?: number;
  color: string;
}

const f = (group: FurnitureGroup, label: string, w: number, d: number, h: number, color: string, z?: number): FurnitureSpec =>
  ({ label, group, w, d, h, color, ...(z ? { z } : {}) });

const WHITE = '#f4f4f4', WOOD = '#a47551', DARK_WOOD = '#7d5a3c', TOP = '#d8cbb3', STEEL = '#c9ccd1', FABRIC = '#8a9a7b', LINEN = '#c9d6e3';

/** Everything that can be placed on the plan. Keys are stored in saved designs: never rename one. */
export const FURNITURE: Record<FurnitureKind, FurnitureSpec> = {
  counter: f('kitchen', 'Counter', 8, 2, 3, TOP),
  kitchenSink: f('kitchen', 'Kitchen sink', 3, 2, 3, TOP),
  stove: f('kitchen', 'Stove', 2.5, 2.2, 3, '#3b3b3b'),
  fridge: f('kitchen', 'Fridge', 2.5, 2.5, 6, '#e6e6e6'),
  island: f('kitchen', 'Island', 6, 3, 3, TOP),
  upperCabinet: f('kitchen', 'Wall cupboard', 6, 1.1, 2.5, '#efe7d8', 4.5),
  pantry: f('kitchen', 'Pantry', 2, 2, 7, '#efe7d8'),
  dishwasher: f('kitchen', 'Dishwasher', 2, 2, 2.9, STEEL),
  microwave: f('kitchen', 'Microwave', 1.75, 1.3, 1, '#3b3b3b', 3),

  toilet: f('bathroom', 'Toilet', 1.6, 2.4, 2.4, WHITE),
  sink: f('bathroom', 'Basin', 2, 1.6, 2.8, WHITE),
  vanity: f('bathroom', 'Vanity', 3, 1.75, 2.8, '#e8e1d5'),
  doubleVanity: f('bathroom', 'Double vanity', 5, 1.75, 2.8, '#e8e1d5'),
  shower: f('bathroom', 'Shower', 3, 3, 6.5, '#bcd9e6'),
  bathtub: f('bathroom', 'Bathtub', 5, 2.5, 1.8, WHITE),
  waterHeater: f('bathroom', 'Water heater', 1.75, 1.75, 4, WHITE),

  bed: f('bedroom', 'Queen bed', 5, 6.67, 2, LINEN),
  kingBed: f('bedroom', 'King bed', 6.33, 6.67, 2, LINEN),
  doubleBed: f('bedroom', 'Double bed', 4.5, 6.25, 2, LINEN),
  singleBed: f('bedroom', 'Single bed', 3.25, 6.25, 2, LINEN),
  bunkBed: f('bedroom', 'Bunk bed', 3.5, 6.5, 5.5, LINEN),
  crib: f('bedroom', 'Baby cot', 2.5, 4.5, 3.2, '#f0e6d2'),
  nightstand: f('bedroom', 'Nightstand', 1.6, 1.4, 2, WOOD),
  dresser: f('bedroom', 'Dresser', 4, 1.6, 2.8, WOOD),
  wardrobe: f('bedroom', 'Wardrobe', 4, 2, 7, DARK_WOOD),
  desk: f('bedroom', 'Desk', 4, 2, 2.5, WOOD),
  chair: f('bedroom', 'Chair', 1.6, 1.6, 3, DARK_WOOD),

  sofa: f('living', 'Sofa', 7, 3, 2.6, FABRIC),
  loveseat: f('living', 'Loveseat', 5, 3, 2.6, FABRIC),
  cornerSofa: f('living', 'Corner sofa', 8, 7, 2.6, FABRIC),
  armchair: f('living', 'Armchair', 2.8, 2.8, 2.6, FABRIC),
  coffeeTable: f('living', 'Coffee table', 4, 2, 1.4, WOOD),
  tvUnit: f('living', 'TV unit', 5, 1.5, 2, DARK_WOOD),
  bookshelf: f('living', 'Bookshelf', 3, 1, 6, WOOD),
  rug: f('living', 'Rug', 8, 5, 0.03, '#c98f6b'),
  plant: f('living', 'Plant', 1.5, 1.5, 4, '#4f8a4b'),
  hammock: f('living', 'Hammock', 10, 3, 3, '#d9a441'),
  rockingChair: f('living', 'Rocking chair', 2.2, 3, 3.3, WOOD),

  table: f('dining', 'Table', 4, 3, 2.5, WOOD),
  dining4: f('dining', 'Dining set, 4 seats', 5.5, 5.5, 2.5, WOOD),
  dining6: f('dining', 'Dining set, 6 seats', 7.5, 6, 2.5, WOOD),
  roundTable: f('dining', 'Round table, 4 seats', 5.5, 5.5, 2.5, WOOD),

  washer: f('laundry', 'Washer', 2.3, 2.3, 3.2, WHITE),
  dryer: f('laundry', 'Dryer', 2.3, 2.3, 3.2, WHITE),
  laundryTub: f('laundry', 'Laundry tub', 2, 2, 3, STEEL),
};

/** Width and depth of a placed piece, with any change the user made. */
export const furnitureSize = (p: { kind: FurnitureKind; w?: number; d?: number }) => {
  const c = FURNITURE[p.kind];
  return { w: p.w ?? c.w, d: p.d ?? c.d };
};

/** Turn a point in a piece's own frame (x across, y front to back, back at -y) into plan feet. */
export const furnitureToPlan = (p: { x: number; y: number; rotation: number }, u: number, v: number) => {
  const a = (-p.rotation * Math.PI) / 180;
  return { x: p.x + u * Math.cos(a) - v * Math.sin(a), y: p.y + u * Math.sin(a) + v * Math.cos(a) };
};

/** The reverse: a plan point in the piece's own frame. */
export const planToFurniture = (p: { x: number; y: number; rotation: number }, q: { x: number; y: number }) => {
  const a = (p.rotation * Math.PI) / 180;
  const dx = q.x - p.x, dy = q.y - p.y;
  return { u: dx * Math.cos(a) - dy * Math.sin(a), v: dx * Math.sin(a) + dy * Math.cos(a) };
};

export const ROOM_TYPES: Record<RoomType, { label: string; color: string }> = {
  bedroom: { label: 'Bedroom', color: '#dbe7f3' },
  bathroom: { label: 'Bathroom', color: '#d5eef0' },
  kitchen: { label: 'Kitchen', color: '#f6e7cf' },
  living: { label: 'Living', color: '#e9f0dc' },
  dining: { label: 'Dining', color: '#f3e3dc' },
  laundry: { label: 'Laundry', color: '#e6e1f0' },
  garage: { label: 'Garage', color: '#e4e4e4' },
  other: { label: 'Room', color: '#efefef' },
};

export const OPENING_DEFAULTS = {
  window: { widthFt: 4, heightFt: 4, sillFt: 3 },
  door: { widthFt: 3, heightFt: 6.83, sillFt: 0 },
  interiorDoor: { widthFt: 2.67, heightFt: 6.83, sillFt: 0 },
};
