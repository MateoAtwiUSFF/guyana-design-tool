// The ten starting designs, from docs/house-specs.md: the five CH&PA house
// sizes, each in a Modern and a Classic Guyanese style.
import type { TrimTier } from '../estimator/catalog';
import type { Design, Finishes } from '../model/types';
import { type DesignSpec, type StorySpec, buildDesign } from './builder';

export interface TemplateInfo {
  id: string;
  name: string;
  category: string;
  style: 'Modern' | 'Classic';
  areaSqft: number;
  beds: number;
  baths: number;
  storiesLabel: string;
  blurb: string;
  build: () => Design;
}

const modernPlaster = (color: string, roofing: string, roofColor: string, trim: string): Finishes => ({
  siding: 'stucco', sidingColor: color, roofing, roofColor, trimColor: trim,
});
const classicLap = (roofColor: string, trim: string, color = '#fbfaf6'): Finishes => ({
  siding: 'hardie-plank', sidingColor: color, roofing: 'zinc', roofColor, trimColor: trim,
});
const GREEN = '#2f5d3a';
const RED = '#9b2d24';

// ── 1. LOW INCOME 650 ────────────────────────────────────────────────────
const compactModern: DesignSpec = {
  name: 'Compact Modern',
  foundation: 'slab',
  roof: { type: 'gable', pitch: 4, overhangFt: 2, parapetFt: 3, ridgeAxis: 'y' },
  finishes: modernPlaster('#f3efe7', 'zinc', '#3d4247', '#2f3a45'),
  stories: [{
    box: [0, 0, 26, 25],
    walls: [[0, 11, 26, 11], [10.5, 0, 10.5, 11], [15.5, 0, 15.5, 11]],
    rooms: [
      ['Bedroom 1', 'bedroom', 0, 0, 10.5, 11],
      ['Bath', 'bathroom', 10.5, 0, 5, 11],
      ['Bedroom 2', 'bedroom', 15.5, 0, 10.5, 11],
      ['Living', 'living', 0, 11, 14, 14],
      ['Kitchen', 'kitchen', 14, 11, 12, 14],
    ],
    doors: [
      { on: 'front', at: 7, w: 3 },
      { on: 'right', at: 14, w: 3 },
      { on: 0, at: 8.7, w: 2.67, swing: 'back', hinge: 'right' },
      { on: 0, at: 12.6, w: 2.5, swing: 'back', hinge: 'left' },
      { on: 0, at: 17.3, w: 2.67, swing: 'back', hinge: 'left' },
    ],
    windows: [
      { on: 'front', at: 11.3, w: 4 }, { on: 'front', at: 20, w: 3, h: 3, sill: 3.5 },
      { on: 'back', at: 4.7, w: 4 }, { on: 'left', at: 5, w: 4 },
      { on: 'back', at: 21.3, w: 4 }, { on: 'right', at: 5, w: 4 },
      { on: 'back', at: 13, w: 2, h: 2, sill: 4.5, style: 'jalousie' },
      { on: 'left', at: 18, w: 4 },
    ],
    runs: [
      ['back', 0, 0.55, ['nightstand', 0.05, 'bed', 0.05, 'nightstand']],
      ['front', 11, 0.4, ['wardrobe']],
      ['back', 0, 17.15, ['nightstand', 0.05, 'bed', 0.05, 'nightstand']],
      ['front', 11, 21.6, ['wardrobe']],
      ['left', 10.5, 0.25, ['shower']],
      ['right', 15.5, 3.4, ['toilet', 0.4, 'sink']],
      ['front', 25, 14.2, ['fridge', ['counter', 2], 'kitchenSink', ['counter', 1.5], 'stove']],
      ['left', 0, 14.5, ['sofa']],
    ],
    furniture: [['coffeeTable', 5.8, 18, 90], ['armchair', 2, 23.2, 180], ['dining4', 19.4, 16.6]],
    porches: [{ x: 2, y: 25, w: 12, h: 5, roof: 'gable', pitch: 3, railing: false }],
  }],
  stairs: [{ x: 7, y: 30, widthFt: 5, dir: 's', from: -1 }],
};

const demeraraCottage: DesignSpec = {
  name: 'Demerara Cottage',
  foundation: 'raised',
  roof: { type: 'hip', pitch: 5, overhangFt: 2, parapetFt: 3, ridgeAxis: 'auto' },
  finishes: classicLap(RED, GREEN),
  fretwork: true,
  // Bedrooms and bath down one side; kitchen, stair and hall down the other.
  // The stair comes up along the left wall and lands facing the bedroom doors.
  stories: [{
    box: [0, 0, 25, 26],
    walls: [[14, 0, 14, 26], [14, 10, 25, 10], [14, 15, 25, 15]],
    rooms: [
      ['Kitchen', 'kitchen', 0, 0, 14, 7],
      ['Hall', 'living', 0, 7, 14, 19],
      ['Bedroom 2', 'bedroom', 14, 0, 11, 10],
      ['Bath', 'bathroom', 14, 10, 11, 5],
      ['Bedroom 1', 'bedroom', 14, 15, 11, 11],
    ],
    doors: [
      { on: 'front', at: 7, w: 5, style: 'double' },
      { on: 0, at: 8.3, w: 2.67, swing: 'right', hinge: 'front' },
      { on: 0, at: 12.5, w: 2.5, swing: 'right', hinge: 'back' },
      { on: 0, at: 16.7, w: 2.67, swing: 'right', hinge: 'back' },
    ],
    windows: [
      { on: 'front', at: 19.5, w: 3.5, style: 'demerara' },
      { on: 'front', at: 11.8, w: 2.5, style: 'jalousie' },
      { on: 'left', at: 20, w: 3.5, style: 'jalousie' },
      { on: 'left', at: 10, w: 3, style: 'jalousie' },
      { on: 'left', at: 4.5, w: 2.5, h: 3, sill: 3.5, style: 'jalousie' },
      { on: 'right', at: 21.5, w: 3, style: 'jalousie' },
      { on: 'right', at: 7, w: 3, style: 'jalousie' },
      { on: 'right', at: 12.5, w: 2, h: 2, sill: 4.5, style: 'jalousie' },
      { on: 'back', at: 18.2, w: 3, style: 'jalousie' },
      { on: 'back', at: 6.8, w: 3, h: 3, sill: 3.5, style: 'jalousie' },
    ],
    runs: [
      ['back', 0, 0.3, ['fridge', ['counter', 2.5], 'kitchenSink', ['counter', 2.5], 'stove']],
      ['back', 0, 15.6, ['bed', 0.1, 'nightstand']],
      ['right', 25, 0.4, ['wardrobe']],
      ['back', 10, 17.2, ['sink', 0.4, 'toilet']],
      ['back', 10, 21.75, ['shower']],
      ['right', 25, 17.35, ['nightstand', 0.05, 'bed', 0.05, 'nightstand']],
      ['back', 15, 18.1, ['wardrobe']],
      ['left', 0, 16, ['sofa']],
      ['right', 14, 19, ['table']],
    ],
    furniture: [['coffeeTable', 5.6, 19.5, 90]],
    porches: [{ x: 0, y: 26, w: 13, h: 6, roof: 'gable', pitch: 3, railing: true }],
  }],
  stairs: [
    { x: 9.1, y: 11.75, widthFt: 3, dir: 'w', from: -1, shape: 'u', turn: 'right' },
    // Compact front stair up to the gallery.
    { x: 8.75, y: 32, widthFt: 3, dir: 's', from: -1, shape: 'u', turn: 'right' },
  ],
};

// ── 2. MODERATE 800 ──────────────────────────────────────────────────────
const parapetHouse: DesignSpec = {
  name: 'Parapet House',
  foundation: 'slab',
  roof: { type: 'flat', pitch: 4, overhangFt: 1, parapetFt: 2.5, ridgeAxis: 'auto' },
  finishes: { siding: 'stucco', sidingColor: '#d9dcdf', roofing: 'membrane', roofColor: '#bfbfbf', trimColor: '#1f2a36' },
  stories: [{
    box: [0, 0, 25, 32],
    walls: [[0, 12, 25, 12], [10, 0, 10, 12], [15, 0, 15, 12], [20, 12, 20, 18.5], [20, 18.5, 25, 18.5]],
    rooms: [
      ['Bedroom 1', 'bedroom', 0, 0, 10, 12],
      ['Bath', 'bathroom', 10, 0, 5, 12],
      ['Bedroom 2', 'bedroom', 15, 0, 10, 12],
      ['Laundry', 'laundry', 20, 12, 5, 6.5],
      ['Living', 'living', 0, 12, 13, 20],
      ['Dining', 'dining', 13, 12, 7, 20],
      ['Kitchen', 'kitchen', 20, 18.5, 5, 13.5],
    ],
    doors: [
      { on: 'front', at: 7, w: 3 },
      { on: 'right', at: 16.25, w: 3 },
      { on: 0, at: 8.2, w: 2.67, swing: 'back', hinge: 'right' },
      { on: 0, at: 12.1, w: 2.5, swing: 'back', hinge: 'left' },
      { on: 0, at: 16.8, w: 2.67, swing: 'back', hinge: 'left' },
      { on: 3, at: 16.2, w: 2.5, style: 'pocket', hinge: 'back' },
    ],
    windows: [
      { on: 'front', at: 12.5, w: 5, h: 5, sill: 2.5 }, { on: 'front', at: 19, w: 3.5 },
      { on: 'right', at: 24.8, w: 3, h: 3, sill: 3.5 },
      { on: 'back', at: 4.7, w: 4 }, { on: 'left', at: 5, w: 4 },
      { on: 'back', at: 20.3, w: 4 }, { on: 'right', at: 5, w: 4 },
      { on: 'back', at: 12.5, w: 2, h: 2, sill: 4.5, style: 'casement' },
      { on: 'left', at: 15.8, w: 4 }, { on: 'left', at: 28, w: 4 },
    ],
    runs: [
      ['back', 0, 0.5, ['nightstand', 0.05, 'bed', 0.05, 'nightstand']],
      ['front', 12, 0.4, ['wardrobe']],
      ['left', 10, 0.25, ['shower']],
      ['right', 15, 3.4, ['toilet', 0.4, 'vanity']],
      ['back', 0, 16.2, ['nightstand', 0.05, 'bed', 0.05, 'nightstand']],
      ['front', 12, 20.6, ['wardrobe']],
      ['back', 12, 20.2, ['washer', 'dryer']],
      ['right', 25, 18.85, ['fridge', ['counter', 2], 'kitchenSink', ['counter', 2], 'stove']],
      ['left', 0, 19.2, ['tvUnit']],
    ],
    furniture: [['sofa', 9.6, 21.7, 270], ['coffeeTable', 5.6, 21.7, 90], ['dining6', 17, 24.8, 90], ['plant', 1.2, 30.8]],
    porches: [{ x: 3, y: 32, w: 8, h: 6, roof: 'flat', pitch: 3, railing: false }],
  }],
  stairs: [{ x: 7, y: 38, widthFt: 4, dir: 's', from: -1 }],
  carports: [{ x: 27, y: 12, w: 12, h: 20 }],
};

const galleryHouse: DesignSpec = {
  name: 'Gallery House',
  foundation: 'raised',
  roof: { type: 'hip', pitch: 5, overhangFt: 2, parapetFt: 3, ridgeAxis: 'auto' },
  finishes: classicLap(GREEN, GREEN),
  fretwork: true,
  stories: [{
    box: [0, 0, 25, 32],
    walls: [[14, 0, 14, 32], [14, 10.5, 25, 10.5], [14, 16, 25, 16], [14, 20.5, 25, 20.5]],
    rooms: [
      ['Kitchen', 'kitchen', 0, 0, 14, 5],
      ['Dining', 'dining', 0, 5, 14, 6],
      ['Hall', 'living', 0, 11, 14, 21],
      ['Bedroom 2', 'bedroom', 14, 0, 11, 10.5],
      ['Bath', 'bathroom', 14, 10.5, 11, 5.5],
      ['Laundry', 'laundry', 14, 16, 11, 4.5],
      ['Bedroom 1', 'bedroom', 14, 20.5, 11, 11.5],
    ],
    doors: [
      { on: 'front', at: 7, w: 5, style: 'double' },
      { on: 0, at: 8.8, w: 2.67, swing: 'right', hinge: 'front' },
      { on: 0, at: 13.1, w: 2.5, swing: 'right', hinge: 'back' },
      { on: 0, at: 18.3, w: 2.5, swing: 'right', hinge: 'back' },
      { on: 0, at: 22.2, w: 2.67, swing: 'right', hinge: 'back' },
    ],
    windows: [
      { on: 'front', at: 19.5, w: 3.5, style: 'demerara' },
      { on: 'front', at: 12, w: 2.5, style: 'demerara' },
      { on: 'left', at: 25.5, w: 4, style: 'demerara' },
      { on: 'left', at: 14, w: 3, style: 'jalousie' },
      { on: 'left', at: 7.5, w: 3, style: 'jalousie' },
      { on: 'right', at: 27, w: 3, style: 'jalousie' },
      { on: 'right', at: 18.3, w: 2, h: 2, sill: 4.5, style: 'jalousie' },
      { on: 'right', at: 13.2, w: 2, h: 2, sill: 4.5, style: 'jalousie' },
      { on: 'right', at: 7.2, w: 3, style: 'jalousie' },
      { on: 'back', at: 18.2, w: 3, style: 'jalousie' },
      { on: 'back', at: 6.8, w: 3, h: 3, sill: 3.5, style: 'jalousie' },
    ],
    runs: [
      ['back', 0, 0.3, ['fridge', ['counter', 2.5], 'kitchenSink', ['counter', 2.5], 'stove']],
      ['back', 0, 15.6, ['bed', 0.1, 'nightstand']],
      ['right', 25, 0.4, ['wardrobe']],
      ['back', 10.5, 16.7, ['vanity', 0.3, 'toilet']],
      ['back', 10.5, 21.75, ['shower']],
      ['back', 16, 17.2, ['washer', 'dryer', 'laundryTub']],
      ['right', 25, 23.1, ['nightstand', 0.05, 'bed', 0.05, 'nightstand']],
      ['back', 20.5, 18.1, ['wardrobe']],
      ['left', 0, 21.5, ['sofa']],
      ['right', 14, 24.6, ['tvUnit']],
    ],
    furniture: [['dining4', 3.6, 7.6], ['coffeeTable', 5.8, 25, 90]],
    porches: [{ x: 0, y: 32, w: 25, h: 7, roof: 'main', pitch: 3, railing: true }],
  }],
  stairs: [
    { x: 9.1, y: 16.5, widthFt: 3, dir: 'w', from: -1, shape: 'u', turn: 'right' },
    { x: 14.125, y: 39, widthFt: 3, dir: 's', from: -1, shape: 'u', turn: 'right' },
  ],
};

// ── 3. MIDDLE 1,200 ──────────────────────────────────────────────────────
const courtyardModern: DesignSpec = {
  name: 'Courtyard Modern',
  foundation: 'slab',
  roof: { type: 'hip', pitch: 5, overhangFt: 2, parapetFt: 3, ridgeAxis: 'auto' },
  finishes: modernPlaster('#f4f1ea', 'tile-look', '#7a3b2c', '#ffffff'),
  // Great room and master at the back on the patio; two bedrooms by the entry.
  stories: [{
    box: [0, 0, 30, 40],
    walls: [
      [18, 0, 18, 40], [18, 14, 30, 14], [23, 14, 23, 21], [0, 21, 12, 21], [18, 21, 30, 21],
      [12, 21, 12, 40], [0, 27, 12, 27], [18, 27, 30, 27],
    ],
    rooms: [
      ['Living', 'living', 0, 0, 10, 11],
      ['Dining', 'dining', 10, 0, 8, 12],
      ['Kitchen', 'kitchen', 0, 11, 12, 10],
      ['Foyer', 'other', 12, 21, 6, 19],
      ['Master bedroom', 'bedroom', 18, 0, 12, 14],
      ['Closet', 'other', 18, 14, 5, 7],
      ['En-suite', 'bathroom', 23, 14, 7, 7],
      ['Bath 2', 'bathroom', 18, 21, 12, 6],
      ['Laundry', 'laundry', 0, 21, 12, 6],
      ['Bedroom 2', 'bedroom', 0, 27, 12, 13],
      ['Bedroom 3', 'bedroom', 18, 27, 12, 13],
    ],
    doors: [
      { on: 'back', at: 13.2, w: 8, style: 'sliding' },
      { on: 'front', at: 15, w: 3.5 },
      { on: 'left', at: 24.7, w: 3 },
      { on: 0, at: 11.5, w: 2.67, swing: 'right', hinge: 'front' },
      { on: 1, at: 21.3, w: 2.5, swing: 'front', hinge: 'right' },
      { on: 1, at: 24.7, w: 2.5, swing: 'front', hinge: 'left' },
      { on: 0, at: 22.7, w: 2.5, swing: 'right', hinge: 'back' },
      { on: 5, at: 25.3, w: 2.5, swing: 'left', hinge: 'front' },
      { on: 0, at: 28.8, w: 2.67, swing: 'right', hinge: 'back' },
      { on: 5, at: 28.8, w: 2.67, swing: 'left', hinge: 'back' },
    ],
    windows: [
      { on: 'back', at: 4.5, w: 5 }, { on: 'back', at: 24, w: 5 },
      { on: 'left', at: 14.8, w: 3, h: 3, sill: 3.5 }, { on: 'left', at: 33.5, w: 4 },
      { on: 'right', at: 6.5, w: 4 }, { on: 'right', at: 15.8, w: 2, h: 2, sill: 4.5, style: 'casement' },
      { on: 'right', at: 24, w: 2, h: 2, sill: 4.5, style: 'casement' }, { on: 'right', at: 33.5, w: 4 },
      { on: 'front', at: 6, w: 4 }, { on: 'front', at: 24, w: 4 },
    ],
    runs: [
      ['left', 0, 3.5, ['tvUnit']],
      ['left', 0, 11.3, ['dishwasher', 'kitchenSink', ['counter', 1.9]]],
      ['front', 21, 0.3, [['counter', 3], 'stove', ['counter', 3], 'fridge']],
      ['right', 30, 1.7, ['nightstand', 0.05, 'kingBed', 0.05, 'nightstand']],
      ['left', 18, 4, ['dresser']],
      ['front', 21, 18.5, ['wardrobe']],
      ['front', 21, 24.4, ['toilet']], ['front', 21, 26.7, ['shower']],
      ['right', 30, 14.3, ['vanity']],
      ['back', 21, 21, ['vanity', 0.5, 'toilet']], ['right', 30, 21.5, ['bathtub']],
      ['back', 21, 3.2, ['washer', 'dryer', 'laundryTub']],
      ['back', 27, 0.9, ['nightstand', 0.05, 'bed', 0.05, 'nightstand']],
      ['right', 12, 33, ['wardrobe']],
      ['back', 27, 20.8, ['nightstand', 0.05, 'bed', 0.05, 'nightstand']],
      ['left', 18, 33, ['wardrobe']],
    ],
    furniture: [
      ['sofa', 7.9, 6, 270], ['coffeeTable', 4.2, 6, 90], ['dining6', 14.7, 6.6, 90],
      ['island', 8.2, 14.6, 0],
    ],
    porches: [
      { x: 11, y: 40, w: 8, h: 5, roof: 'gable', pitch: 3, railing: false },
      { x: 0, y: -8, w: 30, h: 8, roof: 'main', pitch: 3, railing: false },
    ],
  }],
  stairs: [{ x: 15, y: 45, widthFt: 5, dir: 's', from: -1 }],
  carports: [{ x: -22, y: 16, w: 20, h: 20 }],
};

/**
 * The big gallery-house floor, 30 ft wide: hall across the front, stair along
 * the left wall, kitchen behind the master, two bedrooms and a bath at the
 * back around their own lobby. `v` sets where the cross walls fall.
 */
const manorFloor = (v: { back: number; kitchen: number; suite: number; depth: number; kitchenDoor: boolean }): Pick<StorySpec, 'box' | 'walls' | 'rooms' | 'doors' | 'windows' | 'runs' | 'furniture'> => {
  const { back: b, kitchen: k, suite: m, depth: D } = v;
  return {
    box: [0, 0, 30, D],
    walls: [
      [0, b, 11, b], [11, 0, 11, b], [17, 0, 17, b], [11, 8, 17, 8], [17, b, 30, b],
      [17, k, 30, k], [17, k, 17, D], [17, m, 30, m], [23, k, 23, m],
    ],
    rooms: [
      ['Bedroom 3', 'bedroom', 0, 0, 11, b],
      ['Bath 2', 'bathroom', 11, 0, 6, 8],
      ['Bedroom 2', 'bedroom', 17, 0, 13, b],
      ['Hall', 'living', 0, 28, 17, D - 28],
      ['Dining', 'dining', 0, 22, 17, 6],
      ['Kitchen', 'kitchen', 17, b, 13, k - b],
      ['Closet', 'other', 17, k, 6, m - k],
      ['En-suite', 'bathroom', 23, k, 7, m - k],
      ['Master bedroom', 'bedroom', 17, m, 13, D - m],
    ],
    doors: [
      { on: 'front', at: 10, w: 5, style: 'double' },
      { on: 1, at: b - 1.7, w: 2.67, swing: 'left', hinge: 'front' },
      { on: 2, at: b - 1.7, w: 2.67, swing: 'right', hinge: 'front' },
      { on: 3, at: 14, w: 2.5, swing: 'back', hinge: 'left' },
      { on: 6, at: m + 1.8, w: 2.67, swing: 'right', hinge: 'back' },
      { on: 7, at: 21.2, w: 2.5, swing: 'back', hinge: 'right' },
      { on: 7, at: 25, w: 2.5, swing: 'back', hinge: 'left' },
      ...(v.kitchenDoor ? [{ on: 'right' as const, at: b + 2.2, w: 3 }] : []),
    ],
    windows: [
      { on: 'back', at: 5, w: 4, style: 'jalousie' }, { on: 'left', at: 5, w: 3, style: 'jalousie' },
      { on: 'back', at: 15.5, w: 2, h: 2, sill: 4.5, style: 'jalousie' },
      { on: 'back', at: 24, w: 4, style: 'jalousie' }, { on: 'right', at: 5, w: 3.5, style: 'jalousie' },
      { on: 'left', at: 18.6, w: 3, style: 'jalousie' }, { on: 'left', at: 26, w: 3.5, style: 'jalousie' },
      { on: 'left', at: D - 5.5, w: 4, style: 'demerara' },
      { on: 'front', at: 4, w: 3.5, style: 'demerara' }, { on: 'front', at: 14.8, w: 2.5, style: 'demerara' },
      { on: 'front', at: 22, w: 4, style: 'demerara' },
      { on: 'right', at: b + (v.kitchenDoor ? 6 : 4.5), w: 3, h: 3, sill: 3.5, style: 'jalousie' },
      { on: 'right', at: k + 2.2, w: 2, h: 2, sill: 4.5, style: 'jalousie' },
      { on: 'right', at: D - 5.9, w: 3.5, style: 'jalousie' },
    ],
    runs: [
      ['back', 0, 0.85, ['nightstand', 0.05, 'bed', 0.05, 'nightstand']],
      ['front', b, 0.4, ['wardrobe']],
      ['back', 0, 11.25, ['shower', 0.3, 'sink']], ['right', 17, 2.5, ['toilet']],
      ['back', 0, 19.85, ['nightstand', 0.05, 'bed', 0.05, 'nightstand']],
      ['front', b, 24, ['wardrobe']],
      ['back', b, 0.4, ['washer', 'dryer', 'laundryTub']],
      ['front', k, 17.5, ['fridge', ['counter', 1.8], 'kitchenSink', ['counter', 1.8], 'stove']],
      ['left', 17, k + 0.4, ['wardrobe']],
      ['back', k, 23.4, ['toilet']], ['back', k, 26.7, ['shower']], ['right', 30, k + 3.6, ['vanity']],
      ['right', 30, D - 10.7, ['nightstand', 0.05, 'kingBed', 0.05, 'nightstand']],
      ['left', 17, D - 8, ['dresser']],
      ['left', 0, D - 9.2, ['sofa']], ['right', 17, D - 8.2, ['tvUnit']],
    ],
    furniture: [
      ['coffeeTable', 5.8, D - 5.7, 90], ['dining6', 5.4, 26.2, 0],
    ],
  };
};

const plantationHouse: DesignSpec = {
  name: 'Plantation House',
  foundation: 'raised',
  roof: { type: 'hip', pitch: 5, overhangFt: 2.5, parapetFt: 3, ridgeAxis: 'auto' },
  finishes: classicLap('#8f2a22', GREEN),
  fretwork: true,
  stories: [{
    ...manorFloor({ back: 11.5, kitchen: 20, suite: 27, depth: 40, kitchenDoor: true }),
    porches: [
      { x: 0, y: 40, w: 30, h: 8, roof: 'main', pitch: 3, railing: true },
      { x: 30, y: 0, w: 8, h: 48, roof: 'main', pitch: 3, railing: true },
    ],
  }],
  stairs: [
    { x: 9.1, y: 20.25, widthFt: 3, dir: 'w', from: -1, shape: 'u', turn: 'right' },
    { x: 11.6, y: 48, widthFt: 3, dir: 's', from: -1, shape: 'u', turn: 'right' },
  ],
};

// ── 4. HIGH 1,800 ────────────────────────────────────────────────────────
const twoStoreyModern: DesignSpec = {
  name: 'Two-Storey Modern',
  foundation: 'slab',
  roof: { type: 'hip', pitch: 4, overhangFt: 2.5, parapetFt: 3, ridgeAxis: 'auto' },
  finishes: modernPlaster('#ffffff', 'zinc', '#3d4247', '#1f2a36'),
  stories: [
    {
      box: [0, 0, 30, 30],
      walls: [[0, 14.5, 11, 14.5], [11, 14.5, 11, 30], [0, 20, 11, 20], [24, 16, 30, 16], [24, 16, 24, 22], [24, 22, 30, 22]],
      rooms: [
        ['Living', 'living', 0, 0, 12, 14.5],
        ['Dining', 'dining', 12, 0, 9, 14.5],
        ['Kitchen', 'kitchen', 21, 0, 9, 16],
        ['Bath', 'bathroom', 0, 14.5, 11, 5.5],
        ['Guest / study', 'bedroom', 0, 20, 11, 10],
        ['Laundry', 'laundry', 24, 16, 6, 6],
        ['Foyer', 'other', 21, 22, 9, 8],
      ],
      doors: [
        { on: 'back', at: 8, w: 8, style: 'sliding' },
        { on: 'front', at: 25, w: 4, style: 'double' },
        { on: 'right', at: 20.1, w: 3 },
        { on: 1, at: 18.2, w: 2.5, swing: 'left', hinge: 'front' },
        { on: 1, at: 21.8, w: 2.67, swing: 'left', hinge: 'back' },
        { on: 4, at: 20.2, w: 2.5, style: 'pocket', hinge: 'back' },
      ],
      windows: [
        { on: 'back', at: 16.5, w: 5 },
        { on: 'left', at: 11.7, w: 3 }, { on: 'left', at: 17.2, w: 2, h: 2, sill: 4.5, style: 'casement' }, { on: 'left', at: 25.3, w: 4 },
        { on: 'right', at: 6.8, w: 4, h: 3, sill: 3.5 }, { on: 'right', at: 25.5, w: 3 },
        { on: 'front', at: 5, w: 4 }, { on: 'front', at: 17.6, w: 3, h: 6, sill: 1.5, style: 'fixed' },
      ],
      runs: [
        ['left', 0, 3.5, ['tvUnit']],
        ['right', 30, 0.4, ['pantry', 'fridge', ['counter', 2], 'kitchenSink', ['counter', 2.5], 'stove']],
        ['back', 14.5, 0.25, ['shower', 0.4, 'toilet', 0.4, 'vanity']],
        ['left', 0, 21.1, ['nightstand', 0.05, 'bed', 0.05, 'nightstand']],
        ['front', 30, 6.8, ['wardrobe']],
        ['back', 16, 24.5, ['washer', 'dryer']],
      ],
      furniture: [['sofa', 9, 6, 270], ['coffeeTable', 5, 6, 90], ['dining6', 16.2, 7, 90], ['island', 23.2, 7.5, 90], ['plant', 28.8, 28.8]],
      porches: [
        { x: 19, y: 30, w: 11, h: 6, roof: 'flat', pitch: 3, railing: false },
        { x: 2, y: -6, w: 12, h: 6, roof: 'none', pitch: 3, railing: false },
      ],
    },
    {
      box: [0, 0, 30, 30],
      walls: [
        [15, 0, 15, 15], [15, 7.5, 30, 7.5], [22, 7.5, 22, 15], [0, 15, 30, 15], [0, 19, 14, 19],
        [14, 19, 14, 30], [21, 19, 30, 19], [21, 19, 21, 30],
      ],
      rooms: [
        ['Master bedroom', 'bedroom', 0, 0, 15, 15],
        ['En-suite', 'bathroom', 15, 0, 15, 7.5],
        ['Walk-in closet', 'other', 15, 7.5, 7, 7.5],
        ['Bath 2', 'bathroom', 22, 7.5, 8, 7.5],
        ['Bedroom 2', 'bedroom', 0, 19, 14, 11],
        ['Bedroom 3', 'bedroom', 21, 19, 9, 11],
        ['Landing', 'other', 0, 15, 30, 4],
      ],
      doors: [
        { on: 'back', at: 8, w: 6, style: 'sliding' },
        { on: 3, at: 12.9, w: 2.67, swing: 'back', hinge: 'right' },
        { on: 0, at: 9.2, w: 2.5, swing: 'right', hinge: 'back' },
        { on: 0, at: 5.7, w: 2.5, swing: 'right', hinge: 'front' },
        { on: 3, at: 23.7, w: 2.5, swing: 'back', hinge: 'left' },
        { on: 4, at: 12.2, w: 2.67, swing: 'front', hinge: 'right' },
        { on: 6, at: 22.8, w: 2.67, swing: 'front', hinge: 'left' },
      ],
      windows: [
        { on: 'left', at: 12.8, w: 3 }, { on: 'back', at: 20.5, w: 3, h: 3, sill: 4, style: 'casement' },
        { on: 'back', at: 25.5, w: 2, h: 2, sill: 4.5, style: 'casement' },
        { on: 'right', at: 12, w: 2, h: 2, sill: 4.5, style: 'casement' },
        { on: 'front', at: 8, w: 5 }, { on: 'left', at: 24.5, w: 4 },
        { on: 'front', at: 25.5, w: 4 }, { on: 'right', at: 25.5, w: 4 },
        { on: 'front', at: 17.6, w: 3, h: 6, sill: 1.5, style: 'fixed' }, { on: 'left', at: 17, w: 2.5 },
      ],
      runs: [
        ['left', 0, 2.2, ['nightstand', 0.05, 'kingBed', 0.05, 'nightstand']],
        ['front', 15, 3.5, ['dresser']],
        ['back', 0, 17.8, ['doubleVanity', 0.6, 'toilet']], ['right', 30, 1.2, ['bathtub']],
        ['front', 7.5, 19.2, ['shower']],
        ['right', 22, 9, ['wardrobe']], ['front', 15, 15.4, ['wardrobe']],
        ['back', 7.5, 22.3, ['vanity', 0.3, 'toilet']], ['right', 30, 9.7, ['bathtub']],
        ['left', 0, 21.4, ['nightstand', 0.05, 'bed', 0.05, 'nightstand']],
        ['back', 19, 4, ['wardrobe']],
        ['right', 30, 21.35, ['nightstand', 0.05, 'bed', 0.05, 'nightstand']],
        ['back', 19, 25.4, ['wardrobe']],
      ],
      porches: [{ x: 2, y: -6, w: 12, h: 6, roof: 'none', pitch: 3, railing: true }],
    },
  ],
  stairs: [
    { x: 25, y: 36, widthFt: 5, dir: 's', from: -1 },
    // Foot and head both open onto the hallway, clear of every door.
    { x: 19.25, y: 19, widthFt: 3, dir: 's', from: 0, shape: 'u', turn: 'right' },
  ],
  carports: [{ x: 32, y: 6, w: 20, h: 22 }],
};

const grandGallery: DesignSpec = {
  name: 'Grand Gallery House',
  foundation: 'raised',
  roof: { type: 'hip', pitch: 5, overhangFt: 2.5, parapetFt: 3, ridgeAxis: 'auto' },
  finishes: classicLap('#8f2a22', GREEN),
  fretwork: true,
  // A wide centre hall from the front gallery to the kitchen, bedrooms either
  // side. The stair rises along the left of the hall and lands facing it.
  stories: [{
    box: [0, 0, 36, 50],
    walls: [
      [11, 0, 11, 50], [25, 0, 25, 50], [0, 7.5, 11, 7.5], [0, 15.5, 11, 15.5], [0, 21.5, 11, 21.5], [0, 35, 11, 35],
      [25, 8.5, 36, 8.5], [25, 14.5, 36, 14.5], [25, 27, 36, 27], [25, 36, 36, 36], [29, 27, 29, 36], [11, 10.5, 25, 10.5],
    ],
    rooms: [
      ['Hall', 'living', 11, 31, 14, 19],
      ['Dining', 'dining', 11, 10.5, 14, 11],
      ['Kitchen', 'kitchen', 11, 0, 14, 10.5],
      ['Pantry', 'other', 0, 0, 11, 7.5],
      ['Laundry', 'laundry', 0, 7.5, 11, 8],
      ['Bath 2', 'bathroom', 0, 15.5, 11, 6],
      ['Bedroom 3', 'bedroom', 0, 21.5, 11, 13.5],
      ['Bedroom 2', 'bedroom', 0, 35, 11, 15],
      ['Utility', 'other', 25, 0, 11, 8.5],
      ['Bath 3', 'bathroom', 25, 8.5, 11, 6],
      ['Study', 'other', 25, 14.5, 11, 12.5],
      ['Closet', 'other', 25, 27, 4, 9],
      ['Master bath', 'bathroom', 29, 27, 7, 9],
      ['Master bedroom', 'bedroom', 25, 36, 11, 14],
    ],
    doors: [
      { on: 'front', at: 18, w: 5, style: 'double' },
      { on: 'right', at: 39, w: 4, style: 'french', swing: 'right' },
      { on: 'right', at: 5, w: 3 },
      { on: 0, at: 5.7, w: 2.67, swing: 'left', hinge: 'front' },
      { on: 0, at: 13.6, w: 2.67, swing: 'left', hinge: 'front' },
      { on: 0, at: 19.8, w: 2.5, swing: 'left', hinge: 'front' },
      { on: 0, at: 33.2, w: 2.67, swing: 'left', hinge: 'front' },
      { on: 0, at: 36.8, w: 2.67, swing: 'left', hinge: 'back' },
      { on: 1, at: 6.7, w: 2.67, swing: 'right', hinge: 'front' },
      { on: 1, at: 12.8, w: 2.5, swing: 'right', hinge: 'front' },
      { on: 1, at: 20.5, w: 4, style: 'french', swing: 'right' },
      { on: 1, at: 41, w: 2.67, swing: 'right', hinge: 'front' },
      { on: 9, at: 27, w: 2.5, swing: 'back', hinge: 'right' },
      { on: 9, at: 31.2, w: 2.5, swing: 'back', hinge: 'left' },
      { on: 11, at: 18, w: 6, h: 7.5, style: 'arched' },
    ],
    windows: [
      { on: 'front', at: 5.5, w: 4, style: 'demerara' }, { on: 'front', at: 30.5, w: 4, style: 'demerara' },
      { on: 'front', at: 13.2, w: 2.5, style: 'demerara' }, { on: 'front', at: 22.8, w: 2.5, style: 'demerara' },
      { on: 'left', at: 42.5, w: 3.5, style: 'demerara' }, { on: 'left', at: 30.5, w: 3.5, style: 'jalousie' },
      { on: 'left', at: 18.5, w: 2, h: 2, sill: 4.5, style: 'jalousie' }, { on: 'left', at: 13.5, w: 2.5, h: 3, sill: 3.5, style: 'jalousie' },
      { on: 'left', at: 4, w: 2.5, h: 3, sill: 3.5, style: 'jalousie' },
      { on: 'right', at: 45.5, w: 3.5, style: 'jalousie' },
      { on: 'right', at: 31, w: 2, h: 2, sill: 4.5, style: 'jalousie' }, { on: 'right', at: 20.5, w: 4, style: 'demerara' },
      { on: 'right', at: 11.5, w: 2, h: 2, sill: 4.5, style: 'jalousie' },
      { on: 'back', at: 17.9, w: 3, h: 3, sill: 3.5, style: 'jalousie' }, { on: 'back', at: 30.5, w: 3, h: 3, sill: 3.5, style: 'jalousie' },
    ],
    runs: [
      ['back', 0, 11.5, ['fridge', ['counter', 2.4], 'kitchenSink', ['counter', 2.4], 'stove']],
      ['back', 0, 0.4, ['pantry', 'pantry', 'pantry', ['counter', 4]]],
      ['left', 0, 8, ['washer', 'dryer', 'laundryTub']],
      ['back', 15.5, 0.3, ['shower', 0.4, 'toilet', 0.4, 'vanity']],
      ['back', 21.5, 0.85, ['nightstand', 0.05, 'bed', 0.05, 'nightstand']],
      ['front', 35, 0.4, ['wardrobe']],
      ['left', 0, 38.35, ['nightstand', 0.05, 'bed', 0.05, 'nightstand']],
      ['back', 35, 1.5, ['wardrobe']],
      ['back', 0, 25.4, ['laundryTub', 0.2, 'waterHeater']],
      ['back', 8.5, 27.7, ['vanity', 0.4, 'toilet']], ['back', 8.5, 32.72, ['shower']],
      ['back', 14.5, 28, ['bookshelf', 'bookshelf']], ['front', 27, 28.5, ['loveseat']],
      ['left', 25, 27.6, ['wardrobe']],
      ['back', 27, 29.4, ['bathtub']], ['left', 29, 30, ['vanity']], ['right', 36, 30.2, ['toilet']], ['right', 36, 32.6, ['shower']],
      ['right', 36, 41.35, ['nightstand', 0.05, 'bed', 0.05, 'nightstand']],
      ['left', 25, 44.5, ['dresser']],
      ['left', 11, 39.6, ['sofa']], ['right', 25, 43.5, ['tvUnit']],
    ],
    furniture: [
      ['island', 18, 6.4], ['dining6', 18, 16], ['coffeeTable', 17, 43.1, 90],
      ['desk', 33.4, 20.5, 90], ['chair', 31.4, 20.5, 90],
    ],
    porches: [
      { x: 0, y: 50, w: 36, h: 8, roof: 'main', pitch: 3, railing: true },
      { x: -8, y: 0, w: 8, h: 58, roof: 'main', pitch: 3, railing: true },
      { x: 36, y: 0, w: 8, h: 58, roof: 'main', pitch: 3, railing: true },
    ],
  }],
  stairs: [
    { x: 16, y: 30.9, widthFt: 3, dir: 'n', from: -1, shape: 'u', turn: 'left' },
    { x: 19.6, y: 58, widthFt: 3, dir: 's', from: -1, shape: 'u', turn: 'right' },
  ],
};

// ── 5. YOUNG PROFESSIONAL 2,200 ──────────────────────────────────────────
const skylineHouse: DesignSpec = {
  name: 'Skyline House',
  foundation: 'slab',
  roof: { type: 'hip', pitch: 4, overhangFt: 2.5, parapetFt: 3, ridgeAxis: 'auto' },
  finishes: modernPlaster('#f5f3ef', 'zinc', '#3d4247', '#2b2f33'),
  stories: [
    {
      box: [0, 0, 30, 40],
      walls: [
        [0, 28, 12, 28], [12, 28, 12, 40], [12, 33, 19, 33], [19, 33, 19, 40],
        [23.25, 17, 23.25, 33.5], [23.25, 27.2, 30, 27.2], [23.25, 33.5, 30, 33.5],
      ],
      rooms: [
        ['Living', 'living', 0, 0, 12, 15],
        ['Dining', 'dining', 12, 0, 8, 15],
        ['Kitchen', 'kitchen', 20, 0, 10, 14],
        ['Family room', 'living', 0, 16, 19, 12],
        ['Guest bedroom', 'bedroom', 0, 28, 12, 12],
        ['Bath', 'bathroom', 12, 33, 7, 7],
        ['Laundry', 'laundry', 23.25, 27.2, 6.75, 6.3],
        ['Foyer', 'other', 19, 33.5, 11, 6.5],
      ],
      cover: { kind: 'deck', pitch: 3 },
      doors: [
        { on: 'back', at: 7, w: 10, style: 'sliding' },
        { on: 'front', at: 24.5, w: 4, style: 'double' },
        { on: 'right', at: 31.6, w: 3 },
        { on: 1, at: 29.8, w: 2.67, swing: 'left', hinge: 'back' },
        { on: 2, at: 17.2, w: 2.5, swing: 'front', hinge: 'right' },
        { on: 4, at: 31.7, w: 2.5, style: 'pocket', hinge: 'back' },
      ],
      windows: [
        { on: 'back', at: 16, w: 5 }, { on: 'back', at: 24.5, w: 3, h: 3, sill: 3.5 },
        { on: 'left', at: 12, w: 4 }, { on: 'left', at: 18, w: 3 }, { on: 'left', at: 25.5, w: 3 }, { on: 'left', at: 34, w: 4 },
        { on: 'right', at: 6.7, w: 4, h: 3, sill: 3.5 }, { on: 'right', at: 22, w: 3, h: 4, sill: 4, style: 'fixed' },
        { on: 'front', at: 6, w: 4 }, { on: 'front', at: 15.5, w: 2, h: 2, sill: 4.5, style: 'casement' },
        { on: 'right', at: 37, w: 3 },
      ],
      runs: [
        ['left', 0, 3.5, ['tvUnit']],
        ['right', 30, 0.4, ['fridge', ['counter', 2.3], 'kitchenSink', ['counter', 2.3], 'stove']],
        ['left', 0, 18.5, ['sofa']],
        ['right', 23.25, 19.5, ['bookshelf', 'bookshelf']],
        ['back', 28, 0.9, ['nightstand', 0.05, 'bed', 0.05, 'nightstand']],
        ['right', 12, 33.5, ['wardrobe']],
        ['left', 12, 33.4, ['vanity']], ['left', 12, 36.75, ['shower']], ['front', 40, 16.9, ['toilet']],
        ['back', 27.2, 23.7, ['washer', 'dryer']],
      ],
      furniture: [
        ['sofa', 9.5, 6, 270], ['coffeeTable', 5.2, 6, 90], ['dining6', 16, 7.6, 90], ['island', 23.4, 7, 90],
        ['coffeeTable', 5.8, 22, 90], ['armchair', 10.5, 22, 270], ['desk', 15.5, 18.5, 0], ['chair', 15.5, 20.6, 180],
      ],
      porches: [
        { x: 2, y: -8, w: 14, h: 8, roof: 'flat', pitch: 3, railing: false },
        { x: 19, y: 40, w: 11, h: 5, roof: 'flat', pitch: 3, railing: false },
      ],
    },
    {
      box: [0, 0, 30, 34],
      walls: [
        [0, 13, 30, 13], [12, 0, 12, 13], [18, 0, 18, 13], [0, 17, 23.25, 17],
        [14, 17, 14, 34], [14, 27, 30, 27], [23.25, 17, 23.25, 27],
      ],
      rooms: [
        ['Bedroom 2', 'bedroom', 0, 0, 12, 13],
        ['Bath 2', 'bathroom', 12, 0, 6, 13],
        ['Bedroom 3', 'bedroom', 18, 0, 12, 13],
        ['Landing', 'other', 0, 13, 30, 4],
        ['Master bedroom', 'bedroom', 0, 17, 14, 17],
        ['Walk-in closet', 'other', 14, 17, 9.25, 10],
        ['En-suite', 'bathroom', 14, 27, 16, 7],
      ],
      doors: [
        { on: 'front', at: 7, w: 6, style: 'sliding' },
        { on: 0, at: 10.2, w: 2.67, swing: 'back', hinge: 'right' },
        { on: 0, at: 14, w: 2.5, swing: 'back', hinge: 'left' },
        { on: 0, at: 19.8, w: 2.67, swing: 'back', hinge: 'left' },
        { on: 3, at: 12.2, w: 2.67, swing: 'front', hinge: 'right' },
        { on: 4, at: 22, w: 2.5, swing: 'right', hinge: 'back' },
        { on: 4, at: 28.8, w: 2.5, swing: 'right', hinge: 'back' },
      ],
      windows: [
        { on: 'back', at: 5.5, w: 5 }, { on: 'back', at: 15.5, w: 2, h: 2, sill: 4.5, style: 'casement' }, { on: 'back', at: 24.5, w: 5 },
        { on: 'left', at: 6, w: 4 }, { on: 'left', at: 15, w: 2.5 }, { on: 'left', at: 23.3, w: 4 }, { on: 'left', at: 30.5, w: 3 },
        { on: 'right', at: 6, w: 4 }, { on: 'right', at: 22, w: 3, h: 6, sill: 1.5, style: 'fixed' },
        { on: 'right', at: 30.5, w: 2, h: 2, sill: 4.5 }, { on: 'front', at: 20, w: 3, h: 2, sill: 4.5 },
      ],
      runs: [
        ['back', 0, 1.35, ['nightstand', 0.05, 'bed', 0.05, 'nightstand']], ['front', 13, 0.6, ['wardrobe']],
        ['left', 12, 0.3, ['shower']], ['right', 18, 3.4, ['toilet', 0.4, 'vanity']],
        ['back', 0, 20.35, ['nightstand', 0.05, 'bed', 0.05, 'nightstand']], ['front', 13, 25.4, ['wardrobe']],
        ['left', 0, 18.5, ['nightstand', 0.05, 'kingBed', 0.05, 'nightstand']],
        ['right', 14, 23.5, ['dresser']],
        ['right', 23.25, 17.6, ['wardrobe', 'wardrobe']], ['front', 27, 15, ['wardrobe']],
        ['back', 27, 18, ['doubleVanity', 0.6, 'toilet']], ['front', 34, 17.5, ['bathtub']], ['front', 34, 26.7, ['shower']],
      ],
      furniture: [['armchair', 2.2, 31.6, 135]],
    },
  ],
  stairs: [
    { x: 24.5, y: 45, widthFt: 5, dir: 's', from: -1 },
    { x: 28.25, y: 17, widthFt: 3, dir: 's', from: 0, shape: 'u', turn: 'right' },
  ],
  carports: [{ x: 32, y: 18, w: 20, h: 20 }],
};

const bottomHouseFinished: DesignSpec = {
  name: 'Bottom-House Finished',
  foundation: 'slab',
  roof: { type: 'hip', pitch: 5, overhangFt: 2.5, parapetFt: 3, ridgeAxis: 'auto' },
  finishes: classicLap(GREEN, GREEN),
  fretwork: true,
  stories: [
    {
      box: [0, 0, 30, 30],
      walls: [[0, 12, 30, 12], [11, 0, 11, 12], [17, 0, 17, 30], [23.5, 0, 23.5, 12], [17, 18, 30, 18]],
      rooms: [
        ['Family room', 'living', 0, 12, 17, 18],
        ['Office', 'other', 0, 0, 11, 12],
        ['Laundry', 'laundry', 11, 0, 6, 12],
        ['Store', 'other', 17, 0, 6.5, 12],
        ['Plant room', 'other', 23.5, 0, 6.5, 12],
        ['Guest bath', 'bathroom', 17, 12, 13, 6],
        ['Guest bedroom', 'bedroom', 17, 18, 13, 12],
      ],
      doors: [
        { on: 'front', at: 10, w: 5, style: 'double' },
        { on: 'right', at: 6, w: 3 }, { on: 'back', at: 20.2, w: 3 },
        { on: 0, at: 9.2, w: 2.67, swing: 'back', hinge: 'right' },
        { on: 0, at: 14, w: 2.67, swing: 'back', hinge: 'left' },
        { on: 2, at: 7, w: 2.67, swing: 'right', hinge: 'back' },
        { on: 3, at: 7, w: 2.67, swing: 'left', hinge: 'front' },
        { on: 2, at: 13.7, w: 2.5, swing: 'right', hinge: 'back' },
        { on: 2, at: 19.8, w: 2.67, swing: 'right', hinge: 'back' },
      ],
      windows: [
        { on: 'front', at: 23.5, w: 4 }, { on: 'front', at: 4, w: 3.5 },
        { on: 'left', at: 25.7, w: 4 }, { on: 'left', at: 5, w: 4 },
        { on: 'right', at: 24.5, w: 4 }, { on: 'right', at: 15, w: 2, h: 2, sill: 4.5, style: 'casement' },
        { on: 'back', at: 5, w: 4 }, { on: 'back', at: 14, w: 2.5, h: 3, sill: 3.5 },
      ],
      runs: [
        ['back', 0, 3, ['desk']], ['left', 0, 7.5, ['bookshelf']],
        ['left', 11, 0.4, ['washer', 'dryer', 'laundryTub']],
        ['front', 12, 17.5, ['bookshelf']],
        ['front', 12, 24.4, ['waterHeater']],
        ['back', 12, 20, ['vanity', 0.5, 'toilet']], ['back', 12, 26.7, ['shower']],
        ['right', 30, 20.35, ['nightstand', 0.05, 'bed', 0.05, 'nightstand']], ['left', 17, 24, ['wardrobe']],
        ['left', 0, 22.2, ['sofa']], ['right', 17, 23, ['tvUnit']],
      ],
      furniture: [['chair', 5, 3.4, 180], ['coffeeTable', 5.8, 25.7, 90]],
      porches: [{ x: 0, y: 30, w: 30, h: 14, roof: 'none', pitch: 3, railing: false }],
    },
    {
      ...manorFloor({ back: 12, kitchen: 21, suite: 29, depth: 44, kitchenDoor: false }),
      porches: [{ x: 0, y: 44, w: 30, h: 8, roof: 'main', pitch: 3, railing: true }],
    },
  ],
  stairs: [
    { x: 9.92, y: 20.4, widthFt: 3, dir: 'w', from: 0, shape: 'u', turn: 'right' },
  ],
};

const TRIM_BY_CATEGORY: Record<string, TrimTier> = {
  'Low Income': 'pleasant',
  'Moderate Income': 'pleasant',
  'Middle Income': 'comfortable',
  'High Income': 'comfortable',
  'Young Professional': 'extensive',
};

const t = (id: string, spec: DesignSpec, info: Omit<TemplateInfo, 'id' | 'name' | 'build'>): TemplateInfo => ({
  id, name: spec.name, ...info, build: () => buildDesign({ ...spec, trim: TRIM_BY_CATEGORY[info.category] }, `${id}_${Date.now().toString(36)}`),
});

export const TEMPLATES: TemplateInfo[] = [
  t('low-modern', compactModern, { category: 'Low Income', style: 'Modern', areaSqft: 650, beds: 2, baths: 1, storiesLabel: '1 storey, on a slab', blurb: 'A neat box with a deep front canopy. Easy to extend at the back later.' }),
  t('low-classic', demeraraCottage, { category: 'Low Income', style: 'Classic', areaSqft: 650, beds: 2, baths: 1, storiesLabel: 'Raised on columns', blurb: 'The small Guyanese house on stilts: steep hip roof, gallery, fretwork and a Demerara window.' }),
  t('moderate-modern', parapetHouse, { category: 'Moderate Income', style: 'Modern', areaSqft: 800, beds: 2, baths: 1, storiesLabel: '1 storey, on a slab', blurb: 'Flat-roofed "box" look with a parapet, a front porch and a carport.' }),
  t('moderate-classic', galleryHouse, { category: 'Moderate Income', style: 'Classic', areaSqft: 800, beds: 2, baths: 1, storiesLabel: 'Raised on columns', blurb: 'A full-width front gallery, steep hip roof, jalousies and a back stair.' }),
  t('middle-modern', courtyardModern, { category: 'Middle Income', style: 'Modern', areaSqft: 1200, beds: 3, baths: 2, storiesLabel: '1 storey, on a slab', blurb: 'Tile-look roof, open living onto a back patio, en-suite master and a double carport.' }),
  t('middle-classic', plantationHouse, { category: 'Middle Income', style: 'Classic', areaSqft: 1200, beds: 3, baths: 2, storiesLabel: 'Raised on columns', blurb: 'Georgetown style: gallery wrapping the front and side, Demerara windows, fretwork.' }),
  t('high-modern', twoStoreyModern, { category: 'High Income', style: 'Modern', areaSqft: 1800, beds: 4, baths: 3, storiesLabel: '2 storeys', blurb: 'Open-plan ground floor, bedrooms upstairs, a master balcony and a double carport.' }),
  t('high-classic', grandGallery, { category: 'High Income', style: 'Classic', areaSqft: 1800, beds: 3, baths: 3, storiesLabel: 'Raised on columns', blurb: 'A grand raised house with galleries on three sides and a high hip roof.' }),
  t('yp-modern', skylineHouse, { category: 'Young Professional', style: 'Modern', areaSqft: 2220, beds: 4, baths: 3, storiesLabel: '2 storeys', blurb: 'Two storeys with a deck off the master suite, a family room and solar hot water.' }),
  t('yp-classic', bottomHouseFinished, { category: 'Young Professional', style: 'Classic', areaSqft: 2220, beds: 4, baths: 3, storiesLabel: '2 levels', blurb: 'A classic gallery house over a finished bottom house with a guest suite.' }),
];

export const CATEGORIES = ['Low Income', 'Moderate Income', 'Middle Income', 'High Income', 'Young Professional'];
