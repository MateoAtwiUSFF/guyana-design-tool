// Simple 3D shapes for furniture: a few boxes and cylinders per piece, in
// the piece's own frame (u across, v back to front with the back at -d/2,
// y up from the floor), in feet.
import { FURNITURE } from './catalog';
import type { FurnitureKind } from './types';

export interface Solid {
  shape: 'box' | 'cyl';
  /** Centre. */
  u: number;
  y: number;
  v: number;
  /** Box: size across, up, front to back. Cylinder: w is the diameter (d squashes it). */
  w: number;
  h: number;
  d: number;
  color: string;
}

const WHITE = '#f4f4f4', STEEL = '#b9bec5', DARK = '#3b3b3b', LINEN = '#fbfbf7', GLASS = '#bcd9e6';

export const furnitureSolids = (kind: FurnitureKind, w: number, d: number): Solid[] => {
  const c = FURNITURE[kind];
  const W = w / 2, D = d / 2, H = c.h, z = c.z ?? 0;
  const box = (u: number, y: number, v: number, bw: number, bh: number, bd: number, color = c.color): Solid => ({ shape: 'box', u, y, v, w: bw, h: bh, d: bd, color });
  const cyl = (u: number, y: number, v: number, dia: number, bh: number, color = c.color, dd = dia): Solid => ({ shape: 'cyl', u, y, v, w: dia, h: bh, d: dd, color });
  const legs = (top: number, inset = 0.15, size = 0.15, color = c.color): Solid[] =>
    [-1, 1].flatMap((i) => [-1, 1].map((j) => box(i * (W - inset), top / 2, j * (D - inset), size, top, size, color)));
  const chair = (u: number, v: number, facing: number): Solid[] => {
    // facing: 0 = back at -v, PI = back at +v, ±PI/2 = back at ∓u.
    const bu = -Math.sin(facing) * 0.6, bv = -Math.cos(facing) * 0.6;
    const side = Math.abs(Math.sin(facing)) > 0.5;
    return [box(u, 1.5, v, 1.4, 0.15, 1.4, '#7d5a3c'), box(u, 0.75, v, 1.2, 1.5, 1.2, '#7d5a3c'), box(u + bu, 2.4, v + bv, side ? 0.15 : 1.4, 1.6, side ? 1.4 : 0.15, '#7d5a3c')];
  };
  switch (kind) {
    case 'counter':
    case 'kitchenSink':
    case 'dishwasher':
    case 'island': {
      const out = [box(0, (H - 0.15) / 2, 0.05, w - 0.1, H - 0.15, d - 0.2, '#efe7d8'), box(0, H - 0.075, 0, w, 0.15, d, c.color)];
      if (kind === 'kitchenSink') out.push(box(0, H - 0.1, 0.05, Math.min(2.6, w - 0.4), 0.06, d - 0.8, STEEL), cyl(0, H + 0.4, -D + 0.25, 0.12, 0.8, STEEL));
      if (kind === 'dishwasher') out[0]!.color = STEEL;
      return out;
    }
    case 'stove':
      return [box(0, H / 2, 0, w, H, d), ...[-1, 1].flatMap((i) => [-1, 1].map((j) => cyl((i * w) / 4.5, H + 0.02, (j * d) / 4.5, 0.6, 0.04, '#666'))), box(0, H + 0.3, -D + 0.1, w, 0.6, 0.2)];
    case 'upperCabinet':
    case 'microwave':
      return [box(0, z + H / 2, 0, w, H, d)];
    case 'toilet':
      return [box(0, 1.25 + 0.6, -D + 0.3, w, 1.25, 0.55, WHITE), cyl(0, 0.75, 0.25, w * 0.85, 1.5, WHITE, d - 0.65)];
    case 'sink':
      return [cyl(0, 1.4, 0, 0.4, 2.8, WHITE), box(0, 2.65, 0, w, 0.3, d, WHITE), cyl(0, 3.1, -D + 0.2, 0.1, 0.6, STEEL)];
    case 'vanity':
    case 'doubleVanity': {
      const bowls = kind === 'vanity' ? [0] : [-w / 4, w / 4];
      return [box(0, H / 2, 0, w, H, d), box(0, H + 0.04, 0, w, 0.08, d, WHITE), ...bowls.map((u) => cyl(u, H + 0.4, -D + 0.2, 0.1, 0.8, STEEL)), box(0, 5, -D + 0.03, Math.min(w, 2.5 * bowls.length), 2.5, 0.05, '#dfe8ee')];
    }
    case 'shower':
      return [box(0, 0.15, 0, w, 0.3, d, WHITE), box(0, H / 2, D - 0.02, w, H - 0.3, 0.04, GLASS), cyl(0, H - 0.2, -D + 0.6, 0.7, 0.06, STEEL)];
    case 'bathtub':
      return [box(0, H / 2, 0, w, H, d, WHITE), box(0, H - 0.01, 0, w - 0.6, 0.02, d - 0.5, '#d7ebf2')];
    case 'waterHeater':
      return [cyl(0, H / 2, 0, Math.min(w, d), H, WHITE)];
    case 'bed':
    case 'kingBed':
    case 'doubleBed':
    case 'singleBed': {
      const pillows = kind === 'singleBed' ? [0] : [-w / 4, w / 4];
      return [box(0, 0.6, 0, w, 0.6, d, '#7d5a3c'), box(0, 1.2, 0.05, w - 0.1, 0.6, d - 0.25, LINEN), box(0, 1.25, 0.9, w - 0.05, 0.55, d - 1.9, c.color), box(0, 1.9, -D + 0.08, w, 3.8, 0.16, '#7d5a3c'),
        ...pillows.map((u) => box(u, 1.65, -D + 0.75, kind === 'singleBed' ? w - 0.6 : w / 2 - 0.4, 0.35, 1, '#ffffff'))];
    }
    case 'bunkBed':
      return [...[1, 4].flatMap((y) => [box(0, y, 0, w, 0.4, d, '#7d5a3c'), box(0, y + 0.45, 0, w - 0.1, 0.5, d - 0.1, c.color)]),
        ...[-1, 1].flatMap((i) => [-1, 1].map((j) => box(i * (W - 0.08), H / 2, j * (D - 0.08), 0.16, H, 0.16, '#7d5a3c'))), box(W - 0.2, 2.6, -D + 3.25, 0.1, 2.6, 2.4, '#7d5a3c')];
    case 'crib':
      return [box(0, 1.5, 0, w, 0.3, d, LINEN), ...legs(H, 0.08, 0.12, '#d9c7a5'), box(0, H - 0.05, -D + 0.05, w, 0.1, 0.1, '#d9c7a5'), box(0, H - 0.05, D - 0.05, w, 0.1, 0.1, '#d9c7a5'), box(-W + 0.05, H - 0.05, 0, 0.1, 0.1, d, '#d9c7a5'), box(W - 0.05, H - 0.05, 0, 0.1, 0.1, d, '#d9c7a5')];
    case 'desk':
    case 'table':
      return [box(0, H - 0.08, 0, w, 0.16, d), ...legs(H - 0.16)];
    case 'coffeeTable':
      return [box(0, H - 0.1, 0, w, 0.2, d), box(0, 0.4, 0, w - 0.3, 0.1, d - 0.3), ...legs(H - 0.2, 0.12, 0.15)];
    case 'chair':
      return chair(0, 0, 0);
    case 'rockingChair':
      return [...chair(0, 0, 0), box(-W + 0.05, 0.1, 0, 0.1, 0.2, d, c.color), box(W - 0.05, 0.1, 0, 0.1, 0.2, d, c.color)];
    case 'sofa':
    case 'loveseat':
    case 'armchair': {
      const arm = Math.min(0.6, w / 6);
      return [box(0, 0.75, 0.1, w - 2 * arm, 0.9, d - 0.2), box(0, 1.6, -D + 0.35, w, 2, 0.7), box(-W + arm / 2, 1.05, 0, arm, 2.1, d), box(W - arm / 2, 1.05, 0, arm, 2.1, d)];
    }
    case 'cornerSofa':
      return [box(0, 0.75, -D + 1.5, w, 1.5, 3), box(-W + 1.5, 0.75, 1.5, 3, 1.5, d - 3), box(0, 1.6, -D + 0.35, w, 2, 0.7), box(-W + 0.35, 1.6, 0, 0.7, 2, d)];
    case 'tvUnit':
      return [box(0, 0.9, 0, w, 1.8, d), box(0, 1.8 + 1.15, -D + 0.35, w * 0.8, 2.3, 0.12, DARK)];
    case 'bookshelf': {
      const out = [box(-W + 0.05, H / 2, 0, 0.1, H, d), box(W - 0.05, H / 2, 0, 0.1, H, d), box(0, H / 2, -D + 0.03, w, H, 0.06)];
      for (let y = 0.05; y < H; y += 1.2) out.push(box(0, y, 0, w, 0.1, d));
      return out;
    }
    case 'rug':
      return [box(0, 0.015, 0, w, 0.03, d)];
    case 'plant':
      return [cyl(0, 0.6, 0, Math.min(w, d) * 0.5, 1.2, '#b5651d'), cyl(0, 2.4, 0, Math.min(w, d), 2.6, c.color)];
    case 'hammock':
      return [box(0, 1.6, 0, w * 0.75, 0.15, d * 0.8), box(-W * 0.87, 2.2, 0, w * 0.25, 0.04, 0.3, '#8a6d3b'), box(W * 0.87, 2.2, 0, w * 0.25, 0.04, 0.3, '#8a6d3b')];
    case 'dining4': {
      const t = Math.min(w, d) - 2.6;
      return [box(0, 2.42, 0, t, 0.16, t), cyl(0, 1.2, 0, 0.4, 2.4, c.color), ...chair(0, -t / 2 - 0.6, 0), ...chair(0, t / 2 + 0.55, Math.PI), ...chair(-t / 2 - 0.6, 0, -Math.PI / 2), ...chair(t / 2 + 0.55, 0, Math.PI / 2)];
    }
    case 'dining6': {
      const tw = w - 2.6, td = d - 2.6;
      return [box(0, 2.42, 0, tw, 0.16, td), box(-tw / 2 + 0.4, 1.2, 0, 0.3, 2.4, td - 0.8), box(tw / 2 - 0.4, 1.2, 0, 0.3, 2.4, td - 0.8),
        ...[-1, 1].flatMap((s) => [-1, 1].flatMap((side) => chair((s * tw) / 4, side * (td / 2 + 0.55), side < 0 ? 0 : Math.PI))),
        ...chair(-tw / 2 - 0.6, 0, -Math.PI / 2), ...chair(tw / 2 + 0.55, 0, Math.PI / 2)];
    }
    case 'roundTable': {
      const r = Math.min(w, d) / 2 - 1.3;
      return [cyl(0, 2.42, 0, 2 * r, 0.16), cyl(0, 1.2, 0, 0.4, 2.4), ...chair(0, -r - 0.55, 0), ...chair(0, r + 0.55, Math.PI), ...chair(-r - 0.55, 0, -Math.PI / 2), ...chair(r + 0.55, 0, Math.PI / 2)];
    }
    case 'washer':
    case 'dryer':
      return [box(0, H / 2, 0, w, H, d), box(0, H - 0.2, -D + 0.25, w - 0.1, 0.4, 0.4, '#9aa3ad'), cyl(0, H + 0.01, 0.2, 1.3, 0.02, '#9aa3ad')];
  }
  return [box(0, z + H / 2, 0, w, H, d)];
};
