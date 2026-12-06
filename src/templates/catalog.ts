// The ten starting designs, from docs/house-specs.md: the five CH&PA house
// sizes, each in a Modern and a Classic Guyanese style.
import type { TrimTier } from '../estimator/catalog';
import type { Design, Finishes } from '../model/types';
import { type DesignSpec, type StorySpec, buildDesign, flipStorySpec } from './builder';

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
    walls: [[0, 11, 26, 11], [11, 0, 11, 11], [16, 0, 16, 11]],
    rooms: [
      ['Bedroom 1', 'bedroom', 0, 0, 11, 11],
      ['Bath', 'bathroom', 11, 0, 5, 11],
      ['Bedroom 2', 'bedroom', 16, 0, 10, 11],
      ['Living / dining', 'living', 0, 11, 15, 14],
      ['Kitchen', 'kitchen', 15, 11, 11, 14],
    ],
    doors: [
      { on: 'front', at: 7, w: 3 },
      { on: 'right', at: 21, w: 3 },
      { on: 0, at: 8, w: 2.67 }, { on: 0, at: 13.5, w: 2.5 }, { on: 0, at: 19.5, w: 2.67 },
    ],
    windows: [
      { on: 'front', at: 12, w: 5 }, { on: 'front', at: 21, w: 4, h: 3, sill: 3.5 },
      { on: 'right', at: 15, w: 3, h: 3, sill: 3.5 },
      { on: 'back', at: 5.5, w: 4 }, { on: 'left', at: 5.5, w: 4 },
      { on: 'back', at: 21, w: 4 }, { on: 'right', at: 5.5, w: 4 },
      { on: 'back', at: 13.5, w: 2, h: 2, sill: 4.5, style: 'jalousie' },
      { on: 'left', at: 18, w: 4 },
    ],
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
  stories: [{
    box: [0, 0, 25, 26],
    walls: [[0, 14, 25, 14], [14, 14, 14, 26], [10, 0, 10, 14], [15, 0, 15, 10], [10, 10, 25, 10]],
    rooms: [
      ['Hall', 'living', 0, 14, 14, 12],
      ['Bedroom 1', 'bedroom', 14, 14, 11, 12],
      ['Kitchen', 'kitchen', 0, 0, 10, 14],
      ['Bath', 'bathroom', 10, 0, 5, 10],
      ['Bedroom 2', 'bedroom', 15, 0, 10, 10],
    ],
    doors: [
      { on: 'front', at: 6.5, w: 5, style: 'double' },
      { on: 0, at: 5, w: 3 }, { on: 0, at: 12, w: 2.67 }, { on: 0, at: 20, w: 2.67 },
      { on: 4, at: 12.5, w: 2.5 }, { on: 4, at: 20, w: 2.67 },
    ],
    windows: [
      { on: 'front', at: 19.5, w: 3.5, style: 'demerara' },
      { on: 'left', at: 24.5, w: 2.5, style: 'jalousie' },
      { on: 'right', at: 20, w: 3, style: 'jalousie' },
      { on: 'right', at: 5, w: 3, style: 'jalousie' },
      { on: 'back', at: 20, w: 3, style: 'jalousie' },
      { on: 'back', at: 12.5, w: 2, h: 2, sill: 4.5, style: 'jalousie' },
      { on: 'back', at: 5, w: 3, h: 3, sill: 3.5, style: 'jalousie' },
      { on: 'left', at: 4, w: 3, h: 3, sill: 3.5, style: 'jalousie' },
    ],
    porches: [{ x: 0, y: 26, w: 13, h: 6, roof: 'gable', pitch: 3, railing: true }],
  }],
  stairs: [
    { x: 4.75, y: 23, widthFt: 3, dir: 'n', from: -1, shape: 'u', turn: 'left' },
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
    walls: [[0, 11, 25, 11], [11, 0, 11, 11], [16, 0, 16, 11], [20, 11, 20, 15], [14, 15, 25, 15]],
    rooms: [
      ['Bedroom 1', 'bedroom', 0, 0, 11, 11],
      ['Bath', 'bathroom', 11, 0, 5, 11],
      ['Bedroom 2', 'bedroom', 16, 0, 9, 11],
      ['Laundry', 'laundry', 20, 11, 5, 4],
      ['Living', 'living', 0, 15, 14, 17],
      ['Kitchen', 'kitchen', 14, 15, 11, 9],
      ['Dining', 'dining', 14, 24, 11, 8],
    ],
    doors: [
      { on: 'front', at: 7, w: 3 },
      { on: 'right', at: 13, w: 3 },
      { on: 0, at: 8, w: 2.67 }, { on: 0, at: 13.5, w: 2.5 }, { on: 0, at: 18.5, w: 2.67 },
      { on: 3, at: 13, w: 2.67 },
    ],
    windows: [
      { on: 'front', at: 12, w: 6, h: 5, sill: 2.5 }, { on: 'front', at: 19.5, w: 4 },
      { on: 'right', at: 19.5, w: 4, h: 3, sill: 3.5 },
      { on: 'back', at: 5.5, w: 4 }, { on: 'left', at: 5.5, w: 4 },
      { on: 'back', at: 20.5, w: 4 }, { on: 'right', at: 5.5, w: 4 },
      { on: 'back', at: 13.5, w: 2, h: 2, sill: 4.5, style: 'casement' },
      { on: 'left', at: 24, w: 4 },
    ],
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
    walls: [[0, 10, 15, 10], [10, 0, 10, 10], [15, 0, 15, 11], [15, 11, 25, 11], [13, 10, 13, 32], [13, 21, 25, 21]],
    rooms: [
      ['Hall', 'living', 0, 18, 13, 14],
      ['Dining', 'dining', 0, 10, 13, 8],
      ['Bedroom 1', 'bedroom', 13, 21, 12, 11],
      ['Kitchen', 'kitchen', 0, 0, 10, 10],
      ['Bath', 'bathroom', 10, 0, 5, 10],
      ['Bedroom 2', 'bedroom', 15, 0, 10, 11],
      ['Passage', 'other', 13, 11, 12, 10],
    ],
    doors: [
      { on: 'front', at: 6.5, w: 5, style: 'double' },
      { on: 0, at: 5, w: 3 }, { on: 0, at: 14, w: 1.8 },
      { on: 3, at: 19, w: 2.67 }, { on: 5, at: 17, w: 2.67 },
      { on: 4, at: 19.5, w: 2.67 }, { on: 4, at: 14, w: 3 },
    ],
    windows: [
      { on: 'front', at: 19, w: 3.5, style: 'demerara' },
      { on: 'left', at: 29.5, w: 3, style: 'demerara' },
      { on: 'left', at: 14, w: 3, style: 'jalousie' },
      { on: 'right', at: 26.5, w: 3, style: 'jalousie' },
      { on: 'right', at: 5.5, w: 3, style: 'jalousie' },
      { on: 'back', at: 20, w: 3, style: 'jalousie' },
      { on: 'back', at: 12.5, w: 2, h: 2, sill: 4.5, style: 'jalousie' },
      { on: 'back', at: 5, w: 4, h: 3, sill: 3.5, style: 'jalousie' },
      { on: 'left', at: 5, w: 3, h: 3, sill: 3.5, style: 'jalousie' },
    ],
    porches: [{ x: 0, y: 32, w: 25, h: 7, roof: 'main', pitch: 3, railing: true }],
  }],
  stairs: [
    { x: 4.75, y: 27, widthFt: 3, dir: 'n', from: -1, shape: 'u', turn: 'left' },
    { x: 14.125, y: 39, widthFt: 3, dir: 's', from: -1, shape: 'u', turn: 'right' },
  ],
};

// ── 3. MIDDLE 1,200 ──────────────────────────────────────────────────────
// Living at the back opening to a patio; bedrooms down the right side.
const middlePlan: StorySpec = {
  box: [0, 0, 30, 40],
  walls: [
    [14, 0, 14, 34], [18, 0, 18, 40], [14, 10, 18, 10], [18, 14, 30, 14],
    [25, 14, 25, 20], [18, 20, 30, 20], [18, 30, 30, 30], [0, 34, 7, 34], [7, 34, 7, 40],
  ],
  rooms: [
    ['Living', 'living', 0, 0, 14, 16],
    ['Dining', 'dining', 0, 16, 14, 9],
    ['Kitchen', 'kitchen', 0, 25, 14, 9],
    ['Laundry', 'laundry', 0, 34, 7, 6],
    ['Bath 2', 'bathroom', 14, 0, 4, 10],
    ['Master bedroom', 'bedroom', 18, 0, 12, 14],
    ['En-suite', 'bathroom', 18, 14, 7, 6],
    ['Closet', 'other', 25, 14, 5, 6],
    ['Bedroom 2', 'bedroom', 18, 20, 12, 10],
    ['Bedroom 3', 'bedroom', 18, 30, 12, 10],
  ],
  doors: [
    { on: 'back', at: 7, w: 8, style: 'sliding' },
    { on: 'front', at: 12.5, w: 3.5 },
    { on: 'left', at: 37, w: 3 },
    { on: 0, at: 12, w: 3 }, { on: 0, at: 20.5, w: 3 }, { on: 0, at: 29.5, w: 3 },
    { on: 1, at: 11.5, w: 2.67 }, { on: 1, at: 24, w: 2.67 }, { on: 1, at: 32, w: 2.67 },
    { on: 2, at: 16, w: 2.5 }, { on: 3, at: 21.5, w: 2.5 }, { on: 3, at: 27.5, w: 2 },
    { on: 7, at: 3.5, w: 2.67 },
  ],
  windows: [
    { on: 'back', at: 24, w: 5 }, { on: 'back', at: 16, w: 2, h: 2, sill: 4.5, style: 'casement' },
    { on: 'left', at: 9, w: 6, h: 5, sill: 2.5 }, { on: 'left', at: 20.5, w: 4 }, { on: 'left', at: 29.5, w: 4, h: 3, sill: 3.5 },
    { on: 'right', at: 7, w: 4 }, { on: 'right', at: 17, w: 2, h: 2, sill: 4.5, style: 'casement' },
    { on: 'right', at: 25, w: 4 }, { on: 'right', at: 35, w: 4 }, { on: 'front', at: 24, w: 4 },
  ],
};

const courtyardModern: DesignSpec = {
  name: 'Courtyard Modern',
  foundation: 'slab',
  roof: { type: 'hip', pitch: 5, overhangFt: 2, parapetFt: 3, ridgeAxis: 'auto' },
  finishes: modernPlaster('#f4f1ea', 'tile-look', '#7a3b2c', '#ffffff'),
  stories: [{
    ...middlePlan,
    porches: [
      { x: 9, y: 40, w: 8, h: 5, roof: 'gable', pitch: 3, railing: false },
      { x: 0, y: -8, w: 30, h: 8, roof: 'main', pitch: 3, railing: false },
    ],
  }],
  stairs: [{ x: 12.5, y: 45, widthFt: 5, dir: 's', from: -1 }],
  carports: [{ x: -22, y: 16, w: 20, h: 20 }],
};

// The same plan turned around: the hall faces the street and the gallery.
const plantationPlan = flipStorySpec(middlePlan, 40);
plantationPlan.doors = plantationPlan.doors!.map((d) =>
  d.on === 'front' && d.style === 'sliding' ? { ...d, w: 5, style: 'double' } : d.on === 'left' ? { ...d, on: 'left' } : d,
);
plantationPlan.windows = plantationPlan.windows!.map((w) =>
  w.on === 'front' || (w.on === 'right' && w.at > 30) || (w.on === 'left' && w.at > 28)
    ? { ...w, style: 'demerara', w: Math.min(w.w, 4) }
    : w.h === 2 ? w : { ...w, style: 'jalousie' },
);
// A raised house with an inside stair: outside doors open only onto the gallery.
plantationPlan.windows = [
  ...plantationPlan.windows!,
  ...plantationPlan.doors!.filter((d) => d.on === 'back' || d.on === 'left').map((d) => ({ on: d.on, at: d.at, w: 3, h: 3, sill: 3.5, style: 'jalousie' as const })),
];
plantationPlan.doors = plantationPlan.doors!.filter((d) => d.on !== 'back' && d.on !== 'left');
// The hall's side window moves clear of the stair.
plantationPlan.windows = plantationPlan.windows!.map((w) => (w.on === 'left' && Math.abs(w.at - 31) < 0.01 ? { ...w, at: 37, w: 3 } : w));
plantationPlan.rooms = plantationPlan.rooms.map((r) => (r[0] === 'Living' ? ['Hall', ...r.slice(1)] as typeof r : r));

const plantationHouse: DesignSpec = {
  name: 'Plantation House',
  foundation: 'raised',
  roof: { type: 'hip', pitch: 5, overhangFt: 2.5, parapetFt: 3, ridgeAxis: 'auto' },
  finishes: classicLap('#8f2a22', GREEN),
  fretwork: true,
  stories: [{
    ...plantationPlan,
    porches: [
      { x: 0, y: 40, w: 30, h: 8, roof: 'main', pitch: 3, railing: true },
      { x: 30, y: 0, w: 8, h: 48, roof: 'main', pitch: 3, railing: true },
    ],
  }],
  stairs: [
    { x: 4.75, y: 34, widthFt: 3, dir: 'n', from: -1, shape: 'u', turn: 'left' },
    { x: 10, y: 48, widthFt: 3, dir: 's', from: -1, shape: 'u', turn: 'right' },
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
      walls: [[0, 15, 8, 15], [0, 21, 11, 21], [11, 21, 11, 30], [8, 15, 8, 21], [24, 24, 30, 24], [24, 24, 24, 30]],
      rooms: [
        ['Living', 'living', 0, 0, 18, 15],
        ['Kitchen', 'kitchen', 18, 0, 12, 15],
        ['Dining', 'dining', 18, 15, 12, 9],
        ['Bath', 'bathroom', 0, 15, 8, 6],
        ['Guest / study', 'bedroom', 0, 21, 11, 9],
        ['Laundry', 'laundry', 24, 24, 6, 6],
      ],
      doors: [
        { on: 'back', at: 8, w: 8, style: 'sliding' },
        { on: 'front', at: 21.5, w: 4, style: 'double' },
        { on: 'right', at: 27, w: 3 },
        { on: 1, at: 9.5, w: 2.67 }, { on: 3, at: 18, w: 2.5 }, { on: 4, at: 26.5, w: 2.67 },
      ],
      windows: [
        { on: 'back', at: 24, w: 4, h: 3, sill: 3.5 },
        { on: 'left', at: 7.5, w: 5, h: 5, sill: 2.5 }, { on: 'left', at: 18, w: 2, h: 2, sill: 4.5, style: 'casement' }, { on: 'left', at: 25.5, w: 4 },
        { on: 'right', at: 7.5, w: 4, h: 3, sill: 3.5 }, { on: 'right', at: 19.5, w: 4 },
        { on: 'front', at: 5.5, w: 4 }, { on: 'front', at: 27, w: 3, h: 3, sill: 3.5 },
      ],
      porches: [
        { x: 16, y: 30, w: 11, h: 6, roof: 'flat', pitch: 3, railing: false },
        { x: 2, y: -6, w: 12, h: 6, roof: 'none', pitch: 3, railing: false },
      ],
    },
    {
      box: [0, 0, 30, 30],
      walls: [[15, 0, 15, 14], [15, 8, 24, 8], [24, 0, 24, 14], [24, 9, 30, 9], [0, 14, 24, 14], [0, 19, 11.5, 19], [11.5, 19, 11.5, 30], [18, 19, 30, 19], [18, 19, 18, 30]],
      rooms: [
        ['Master bedroom', 'bedroom', 0, 0, 15, 14],
        ['En-suite', 'bathroom', 15, 0, 9, 8],
        ['Walk-in closet', 'other', 15, 8, 9, 6],
        ['Bath 2', 'bathroom', 24, 0, 6, 9],
        ['Bedroom 2', 'bedroom', 0, 19, 11.5, 11],
        ['Bedroom 3', 'bedroom', 18, 19, 12, 11],
        ['Family / landing', 'other', 0, 14, 30, 5],
      ],
      doors: [
        { on: 'back', at: 8, w: 6, style: 'sliding' },
        { on: 4, at: 6, w: 2.67 }, { on: 0, at: 4, w: 2.5 }, { on: 0, at: 11, w: 2.5 },
        { on: 3, at: 27, w: 2.5 }, { on: 5, at: 9, w: 2.67 }, { on: 7, at: 21, w: 2.67 },
      ],
      windows: [
        { on: 'left', at: 7, w: 4 }, { on: 'back', at: 19.5, w: 3, h: 3, sill: 4, style: 'casement' },
        { on: 'back', at: 27, w: 2, h: 2, sill: 4.5, style: 'casement' },
        { on: 'front', at: 6, w: 5 }, { on: 'left', at: 24.5, w: 4 },
        { on: 'front', at: 24, w: 5 }, { on: 'right', at: 24.5, w: 4 },
        { on: 'front', at: 15, w: 3, h: 6, sill: 1.5, style: 'fixed' },
      ],
      porches: [{ x: 2, y: -6, w: 12, h: 6, roof: 'none', pitch: 3, railing: true }],
    },
  ],
  stairs: [
    { x: 21.5, y: 36, widthFt: 5, dir: 's', from: -1 },
    { x: 16.5, y: 19, widthFt: 3, dir: 's', from: 0, shape: 'u', turn: 'right' },
  ],
  carports: [{ x: 32, y: 6, w: 20, h: 22 }],
};

const grandGallery: DesignSpec = {
  name: 'Grand Gallery House',
  foundation: 'raised',
  roof: { type: 'hip', pitch: 5, overhangFt: 2.5, parapetFt: 3, ridgeAxis: 'auto' },
  finishes: classicLap('#8f2a22', GREEN),
  fretwork: true,
  stories: [{
    box: [0, 0, 36, 50],
    walls: [
      [11, 0, 11, 50], [25, 0, 25, 50], [0, 34, 11, 34], [0, 20, 11, 20], [0, 14, 11, 14],
      [11, 30, 25, 30], [11, 18, 25, 18], [11, 4, 25, 4], [16, 0, 16, 4],
      [25, 34, 36, 34], [25, 24, 36, 24], [25, 10, 36, 10],
    ],
    rooms: [
      ['Hall', 'living', 11, 30, 14, 20],
      ['Dining', 'dining', 11, 18, 14, 12],
      ['Kitchen', 'kitchen', 11, 4, 14, 14],
      ['Powder room', 'bathroom', 11, 0, 5, 4],
      ['Pantry', 'other', 16, 0, 9, 4],
      ['Bedroom 2', 'bedroom', 0, 34, 11, 16],
      ['Bedroom 3', 'bedroom', 0, 20, 11, 14],
      ['Bath', 'bathroom', 0, 14, 11, 6],
      ['Store / utility', 'other', 0, 0, 11, 14],
      ['Master bedroom', 'bedroom', 25, 34, 11, 16],
      ['Master bath + closet', 'bathroom', 25, 24, 11, 10],
      ['Study', 'other', 25, 10, 11, 14],
      ['Back room', 'other', 25, 0, 11, 10],
    ],
    noStage: ['Powder room'],
    doors: [
      { on: 'front', at: 18, w: 5, style: 'double' },
      { on: 'right', at: 42, w: 5, style: 'double' },
      { on: 'right', at: 5, w: 3 },
      { on: 0, at: 42, w: 2.67 }, { on: 0, at: 26, w: 2.67 }, { on: 0, at: 18.9, w: 2 }, { on: 0, at: 9, w: 2.67 },
      { on: 1, at: 42, w: 2.67 }, { on: 1, at: 21, w: 2.67 }, { on: 1, at: 7, w: 3 },
      { on: 9, at: 30, w: 2.5 }, { on: 5, at: 18, w: 6 }, { on: 6, at: 18, w: 4 },
      { on: 7, at: 13.5, w: 2.2 }, { on: 7, at: 20.5, w: 2.67 },
    ],
    windows: [
      { on: 'front', at: 5.5, w: 4, style: 'demerara' }, { on: 'front', at: 30.5, w: 4, style: 'demerara' },
      { on: 'left', at: 42, w: 3.5, style: 'demerara' }, { on: 'left', at: 27, w: 4, style: 'jalousie' },
      { on: 'left', at: 17, w: 2, h: 2, sill: 4.5, style: 'jalousie' }, { on: 'left', at: 7, w: 3, style: 'jalousie' },
      { on: 'right', at: 29, w: 2, h: 2, sill: 4.5, style: 'jalousie' }, { on: 'right', at: 17, w: 3.5, style: 'demerara' },
      { on: 'back', at: 18, w: 4, h: 3, sill: 3.5, style: 'jalousie' }, { on: 'back', at: 30.5, w: 3, style: 'jalousie' },
    ],
    porches: [
      { x: 0, y: 50, w: 36, h: 8, roof: 'main', pitch: 3, railing: true },
      { x: -8, y: 0, w: 8, h: 58, roof: 'main', pitch: 3, railing: true },
      { x: 36, y: 0, w: 8, h: 58, roof: 'main', pitch: 3, railing: true },
    ],
  }],
  stairs: [
    { x: 15.75, y: 40, widthFt: 3, dir: 'n', from: -1, shape: 'u', turn: 'left' },
    { x: 21.25, y: 58, widthFt: 3, dir: 's', from: -1, shape: 'u', turn: 'right' },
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
      walls: [[0, 28, 12, 28], [12, 28, 12, 40], [12, 34, 20, 34], [20, 34, 20, 40], [18, 16, 26, 16], [18, 16, 18, 23], [18, 23, 26, 23], [26, 16, 26, 30], [26, 30, 30, 30]],
      rooms: [
        ['Living', 'living', 0, 0, 18, 16],
        ['Kitchen', 'kitchen', 18, 0, 12, 16],
        ['Dining', 'dining', 0, 16, 12, 12],
        ['Guest bedroom', 'bedroom', 0, 28, 12, 12],
        ['Bath', 'bathroom', 12, 34, 8, 6],
        ['Laundry', 'laundry', 18, 16, 8, 7],
        ['Office nook', 'other', 18, 23, 8, 5],
      ],
      cover: { kind: 'deck', pitch: 3 },
      doors: [
        { on: 'back', at: 9, w: 10, style: 'sliding' },
        { on: 'front', at: 23, w: 4, style: 'double' },
        { on: 'right', at: 33, w: 3 },
        { on: 1, at: 31, w: 2.67 }, { on: 2, at: 16, w: 2.5 }, { on: 5, at: 19.5, w: 2.67 }, { on: 8, at: 28, w: 3 },
      ],
      windows: [
        { on: 'back', at: 24, w: 4, h: 3, sill: 3.5 },
        { on: 'left', at: 8, w: 5, h: 5, sill: 2.5 }, { on: 'left', at: 22, w: 4 }, { on: 'left', at: 34, w: 4 },
        { on: 'right', at: 8, w: 4, h: 3, sill: 3.5 },
        { on: 'front', at: 6, w: 4 }, { on: 'front', at: 16, w: 2, h: 2, sill: 4.5, style: 'casement' },
      ],
      porches: [{ x: 2, y: -8, w: 14, h: 8, roof: 'flat', pitch: 3, railing: false }],
    },
    {
      box: [0, 0, 30, 34],
      walls: [[0, 12, 30, 12], [12, 0, 12, 12], [18, 0, 18, 12], [0, 17, 26, 17], [14, 17, 14, 34], [14, 25, 26, 25], [26, 17, 26, 34], [21, 25, 21, 34]],
      rooms: [
        ['Bedroom 2', 'bedroom', 0, 0, 12, 12],
        ['Bath 2', 'bathroom', 12, 0, 6, 12],
        ['Bedroom 3', 'bedroom', 18, 0, 12, 12],
        ['Family / landing', 'other', 0, 12, 26, 5],
        ['Master bedroom', 'bedroom', 0, 17, 14, 17],
        ['En-suite', 'bathroom', 14, 17, 12, 8],
        ['Walk-in closet', 'other', 14, 25, 7, 9],
        ['Linen', 'other', 21, 25, 5, 9],
      ],
      doors: [
        { on: 'front', at: 7, w: 6, style: 'sliding' },
        { on: 0, at: 6, w: 2.67 }, { on: 0, at: 15, w: 2.5 }, { on: 0, at: 24, w: 2.67 },
        { on: 3, at: 7, w: 2.67 }, { on: 4, at: 21, w: 2.5 }, { on: 4, at: 29, w: 2.5 },
      ],
      windows: [
        { on: 'back', at: 6, w: 5 }, { on: 'back', at: 15, w: 2, h: 2, sill: 4.5, style: 'casement' }, { on: 'back', at: 24, w: 5 },
        { on: 'left', at: 6, w: 4 }, { on: 'left', at: 25, w: 5 },
        { on: 'right', at: 6, w: 4 }, { on: 'right', at: 23, w: 3, h: 6, sill: 1.5, style: 'fixed' },
        { on: 'front', at: 20, w: 3, h: 3, sill: 3.5 }, { on: 'front', at: 28, w: 2.5, style: 'fixed' },
      ],
    },
  ],
  stairs: [
    { x: 23, y: 40, widthFt: 5, dir: 's', from: -1 },
    { x: 28, y: 16.5, widthFt: 3.5, dir: 's', from: 0 },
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
      walls: [[0, 10, 10, 10], [10, 0, 10, 10], [10, 7, 18, 7], [18, 0, 18, 19], [18, 19, 30, 19], [18, 19, 18, 30], [24, 13, 30, 13], [24, 13, 24, 19], [24, 0, 24, 13]],
      rooms: [
        ['Family room', 'living', 0, 16, 18, 14],
        ['Office', 'other', 0, 0, 10, 10],
        ['Laundry', 'laundry', 10, 0, 8, 7],
        ['Store', 'other', 18, 0, 6, 19],
        ['Plant room', 'other', 24, 0, 6, 13],
        ['Guest bath', 'bathroom', 24, 13, 6, 6],
        ['Guest bedroom', 'bedroom', 18, 19, 12, 11],
      ],
      doors: [
        { on: 'front', at: 8, w: 5, style: 'double' },
        { on: 'right', at: 6, w: 3 }, { on: 'back', at: 21, w: 3 },
        { on: 0, at: 5, w: 2.67 }, { on: 2, at: 14, w: 2.67 }, { on: 3, at: 12, w: 3 },
        { on: 5, at: 21, w: 2.67 }, { on: 4, at: 27, w: 2.5 }, { on: 8, at: 10, w: 2.5 },
      ],
      windows: [
        { on: 'front', at: 24, w: 4 },
        { on: 'left', at: 28, w: 3 }, { on: 'left', at: 5, w: 4 },
        { on: 'right', at: 24.5, w: 4 }, { on: 'right', at: 16, w: 2, h: 2, sill: 4.5, style: 'casement' },
        { on: 'back', at: 5, w: 4 }, { on: 'back', at: 14, w: 3, h: 3, sill: 3.5 },
      ],
      porches: [{ x: 0, y: 30, w: 30, h: 14, roof: 'none', pitch: 3, railing: false }],
    },
    {
      box: [0, 0, 30, 44],
      walls: [[13, 0, 13, 30], [18, 0, 18, 30], [13, 9, 18, 9], [18, 11, 30, 11], [18, 22, 30, 22], [0, 30, 13, 30], [13, 30, 30, 30], [16, 30, 16, 44]],
      rooms: [
        ['Hall', 'living', 0, 30, 16, 14],
        ['Master bedroom', 'bedroom', 16, 30, 14, 14],
        ['Dining', 'dining', 0, 16, 13, 14],
        ['Kitchen', 'kitchen', 0, 0, 13, 16],
        ['Bath 2', 'bathroom', 13, 0, 5, 9],
        ['Bedroom 2', 'bedroom', 18, 0, 12, 11],
        ['Bedroom 3', 'bedroom', 18, 11, 12, 11],
        ['Master bath + closet', 'bathroom', 18, 22, 12, 8],
      ],
      doors: [
        { on: 'front', at: 8, w: 5, style: 'double' },
        { on: 0, at: 12, w: 3 }, { on: 0, at: 22, w: 3 }, { on: 2, at: 15.5, w: 2.5 },
        { on: 1, at: 5.5, w: 2.67 }, { on: 1, at: 16.5, w: 2.67 },
        { on: 6, at: 24, w: 2.5 }, { on: 6, at: 14.5, w: 2.5 }, { on: 7, at: 32, w: 2.67 }, { on: 5, at: 6.5, w: 6 },
      ],
      windows: [
        { on: 'front', at: 23, w: 4, style: 'demerara' },
        { on: 'left', at: 37, w: 3.5, style: 'demerara' }, { on: 'left', at: 28, w: 3, style: 'jalousie' }, { on: 'left', at: 8, w: 4, h: 3, sill: 3.5, style: 'jalousie' },
        { on: 'right', at: 37, w: 3.5, style: 'jalousie' }, { on: 'right', at: 26, w: 2, h: 2, sill: 4.5, style: 'jalousie' },
        { on: 'right', at: 16.5, w: 4, style: 'jalousie' }, { on: 'right', at: 5.5, w: 4, style: 'jalousie' },
        { on: 'back', at: 6, w: 4, h: 3, sill: 3.5, style: 'jalousie' }, { on: 'back', at: 24, w: 4, style: 'jalousie' },
        { on: 'back', at: 15.5, w: 2, h: 2, sill: 4.5, style: 'jalousie' },
      ],
      porches: [{ x: 0, y: 44, w: 30, h: 8, roof: 'main', pitch: 3, railing: true }],
    },
  ],
  stairs: [
    { x: 4.75, y: 25.75, widthFt: 3, dir: 'n', from: 0, shape: 'u', turn: 'left' },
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
