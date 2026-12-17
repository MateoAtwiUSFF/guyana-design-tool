// Plan symbols for furniture and fixtures, drawn the way architects do:
// a toilet shows its cistern and bowl, a bed its pillows and turned-back
// sheet. The same parts draw on screen (SVG) and in the PDF drawing set.
//
// Parts are in the piece's own frame, in feet: u runs side to side
// (-w/2 … w/2), v runs back to front (-d/2 … d/2), and the back of the
// piece (against the wall) is at -d/2.
import type { FurnitureKind } from './types';

/** paper: plain white; tint: a light wash of the piece's colour; none: outline only. */
export type PartFill = 'paper' | 'tint' | 'none';

export type Part =
  | { t: 'rect'; x: number; y: number; w: number; h: number; r?: number; fill?: PartFill; dash?: boolean }
  | { t: 'ellipse'; cx: number; cy: number; rx: number; ry: number; fill?: PartFill; dash?: boolean }
  | { t: 'line'; x1: number; y1: number; x2: number; y2: number; dash?: boolean }
  | { t: 'path'; pts: [number, number][]; closed?: boolean; fill?: PartFill; dash?: boolean };

const rect = (x: number, y: number, w: number, h: number, extra: Partial<Extract<Part, { t: 'rect' }>> = {}): Part => ({ t: 'rect', x, y, w, h, ...extra });
const circle = (cx: number, cy: number, r: number, extra: Partial<Extract<Part, { t: 'ellipse' }>> = {}): Part => ({ t: 'ellipse', cx, cy, rx: r, ry: r, ...extra });
const ellipse = (cx: number, cy: number, rx: number, ry: number, extra: Partial<Extract<Part, { t: 'ellipse' }>> = {}): Part => ({ t: 'ellipse', cx, cy, rx, ry, ...extra });
const line = (x1: number, y1: number, x2: number, y2: number, dash?: boolean): Part => ({ t: 'line', x1, y1, x2, y2, ...(dash ? { dash } : {}) });

/** A chair seen from above, its back towards `facing` radians (0 = back at -v). */
const chairAt = (cx: number, cy: number, facing: number, s = 1.4): Part[] => {
  const h = s / 2;
  const rot = (u: number, v: number): [number, number] => [cx + u * Math.cos(facing) - v * Math.sin(facing), cy + u * Math.sin(facing) + v * Math.cos(facing)];
  const box = (u0: number, v0: number, u1: number, v1: number): Part => ({ t: 'path', closed: true, fill: 'paper', pts: [rot(u0, v0), rot(u1, v0), rot(u1, v1), rot(u0, v1)] });
  return [box(-h, -h, h, h), box(-h, -h, h, -h + 0.25)];
};

/** Bed with `pillows` pillows and a turned-back sheet. */
const bed = (w: number, d: number, pillows: number): Part[] => {
  const W = w / 2, D = d / 2;
  const pw = (w - 0.5 - 0.2 * (pillows - 1)) / pillows;
  const out: Part[] = [rect(-W, -D, w, d, { r: 0.15, fill: 'paper' })];
  for (let i = 0; i < pillows; i++) out.push(rect(-W + 0.25 + i * (pw + 0.2), -D + 0.3, pw, 1, { r: 0.25 }));
  const fold = -D + 1.7;
  out.push(line(-W, fold, W, fold), line(-W, fold + 0.35, W, fold + 0.35));
  return out;
};

/** Sofa: back, arms and `seats` cushions. */
const sofa = (w: number, d: number, seats: number): Part[] => {
  const W = w / 2, D = d / 2, arm = Math.min(0.6, w / 6), back = Math.min(0.75, d / 3);
  const out: Part[] = [
    rect(-W, -D, w, d, { r: 0.3, fill: 'tint' }),
    rect(-W + arm, -D, w - 2 * arm, back, { fill: 'none' }),
    line(-W + arm, -D + back, -W + arm, D),
    line(W - arm, -D + back, W - arm, D),
  ];
  const sw = (w - 2 * arm) / seats;
  for (let i = 1; i < seats; i++) out.push(line(-W + arm + i * sw, -D + back, -W + arm + i * sw, D));
  return out;
};

export const furnitureSymbol = (kind: FurnitureKind, w: number, d: number): Part[] => {
  const W = w / 2, D = d / 2;
  const box = (extra: Partial<Extract<Part, { t: 'rect' }>> = {}) => rect(-W, -D, w, d, { fill: 'paper', ...extra });
  switch (kind) {
    case 'counter':
      return [box(), line(-W, D - 0.15, W, D - 0.15)];
    case 'kitchenSink': {
      const bw = Math.min(1.3, (w - 0.6) / 2);
      return [box(), line(-W, D - 0.15, W, D - 0.15),
        rect(-bw - 0.05, -D + 0.45, bw, d - 0.9, { r: 0.15 }), rect(0.05, -D + 0.45, bw, d - 0.9, { r: 0.15 }), circle(0, -D + 0.25, 0.1)];
    }
    case 'stove': {
      const r = Math.min(w, d) / 6;
      return [box(), ...[-1, 1].flatMap((i) => [-1, 1].map((j) => circle((i * w) / 4.5, (j * d) / 4.5 + 0.05, r))), line(-W, -D + 0.25, W, -D + 0.25)];
    }
    case 'fridge':
      return [box(), line(-W, D - 0.3, W, D - 0.3), line(-W + 0.2, -D + 0.2, W - 0.2, D - 0.5)];
    case 'island':
      return [box(), line(-W, D - 0.9, W, D - 0.9, true)];
    case 'upperCabinet':
      return [box({ dash: true, fill: 'none' }), line(-W, -D, W, D, true)];
    case 'pantry':
      return [box(), line(-W, -D, W, D), line(-W, D, W, -D)];
    case 'dishwasher':
      return [box(), rect(-W + 0.2, -D + 0.2, w - 0.4, d - 0.4), line(-W, D - 0.15, W, D - 0.15)];
    case 'microwave':
      return [box({ dash: true }), rect(-W + 0.15, -D + 0.15, w - 0.6, d - 0.3)];

    case 'toilet': {
      const tank = Math.min(0.6, d * 0.25);
      const bowlD = d - tank;
      return [rect(-W, -D, w, tank, { r: 0.1, fill: 'paper' }),
        ellipse(0, -D + tank + bowlD / 2, W * 0.85, bowlD / 2 - 0.02, { fill: 'paper' }),
        ellipse(0, -D + tank + bowlD / 2 + 0.05, W * 0.55, bowlD / 2 - 0.3)];
    }
    case 'sink':
      return [box({ r: 0.2 }), ellipse(0, 0.1, W - 0.3, D - 0.35), circle(0, -D + 0.2, 0.08)];
    case 'vanity':
      return [box(), ellipse(0, 0.05, Math.min(0.9, W - 0.3), D - 0.4), circle(0, -D + 0.2, 0.08)];
    case 'doubleVanity':
      return [box(), ...[-1, 1].flatMap((s) => [ellipse((s * w) / 4, 0.05, Math.min(0.9, w / 4 - 0.25), D - 0.4), circle((s * w) / 4, -D + 0.2, 0.08)])];
    case 'shower':
      return [box(), line(-W, -D, W, D), line(-W, D, W, -D), circle(0, 0, 0.15, { fill: 'paper' })];
    case 'bathtub':
      return [box({ r: 0.2 }), rect(-W + 0.3, -D + 0.25, w - 0.55, d - 0.5, { r: Math.min(0.9, d / 2 - 0.3) }), circle(-W + 0.65, 0, 0.1)];
    case 'waterHeater':
      return [circle(0, 0, Math.min(W, D), { fill: 'paper' }), circle(0, 0, Math.min(W, D) * 0.55), line(-0.3, 0, 0.3, 0)];

    case 'bed':
    case 'kingBed':
    case 'doubleBed':
      return bed(w, d, 2);
    case 'singleBed':
      return bed(w, d, 1);
    case 'bunkBed':
      return [...bed(w, d, 1), rect(W - 0.35, -D + 2, 0.25, 2.5, { fill: 'none' }), line(W - 0.35, -D + 2.6, W - 0.1, -D + 2.6), line(W - 0.35, -D + 3.2, W - 0.1, -D + 3.2), line(W - 0.35, -D + 3.8, W - 0.1, -D + 3.8)];
    case 'crib': {
      const out: Part[] = [box(), rect(-W + 0.15, -D + 0.15, w - 0.3, d - 0.3)];
      for (let v = -D + 0.5; v < D - 0.3; v += 0.5) out.push(line(-W, v, -W + 0.15, v), line(W - 0.15, v, W, v));
      return out;
    }
    case 'nightstand':
      return [box(), circle(0, -0.05, Math.min(W, D) * 0.45)];
    case 'dresser':
      return [box(), line(-W, D - 0.2, W, D - 0.2), ...[-1, 0, 1].map((i) => line((i * w) / 3, D - 0.2, (i * w) / 3, D))];
    case 'wardrobe': {
      const out: Part[] = [box(), line(-W + 0.15, 0, W - 0.15, 0)];
      for (let u = -W + 0.4; u < W - 0.2; u += 0.45) out.push(line(u - 0.12, -D + 0.25, u + 0.12, D - 0.25));
      return out;
    }
    case 'desk':
      return [box(), rect(-W + 0.15, -D + 0.15, w * 0.35, d - 0.3, { fill: 'none' })];
    case 'chair':
      return chairAt(0, 0, 0, Math.min(w, d));

    case 'sofa':
      return sofa(w, d, 3);
    case 'loveseat':
      return sofa(w, d, 2);
    case 'armchair':
      return sofa(w, d, 1);
    case 'cornerSofa': {
      const b = 0.75, seat = 3;
      return [
        { t: 'path', closed: true, fill: 'tint', pts: [[-W, -D], [W, -D], [W, -D + seat], [-W + seat, -D + seat], [-W + seat, D], [-W, D]] },
        line(-W + b, -D + b, W, -D + b), line(-W + b, -D + b, -W + b, D),
        line(-W + seat, -D + b, -W + seat, -D + seat), line(-W + b, -D + seat, -W + seat, -D + seat),
        line(W - 0.6, -D + b, W - 0.6, -D + seat), line(-W + b, D - 0.6, -W + seat, D - 0.6),
        line((-W + seat + W) / 2, -D + b, (-W + seat + W) / 2, -D + seat), line(-W + b, (-D + seat + D) / 2, -W + seat, (-D + seat + D) / 2),
      ];
    }
    case 'rockingChair':
      return [...chairAt(0, 0, 0, Math.min(w - 0.4, 2)), line(-W + 0.05, -D, -W + 0.05, D), line(W - 0.05, -D, W - 0.05, D)];
    case 'coffeeTable':
      return [box({ r: 0.2 }), rect(-W + 0.2, -D + 0.2, w - 0.4, d - 0.4, { r: 0.1 })];
    case 'tvUnit':
      return [box(), rect(-W * 0.8, -D + 0.25, w * 0.8, 0.25, { fill: 'none' })];
    case 'bookshelf': {
      const out: Part[] = [box()];
      for (let u = -W + 1; u < W - 0.2; u += 1) out.push(line(u, -D, u, D));
      return out;
    }
    case 'rug':
      return [box({ fill: 'tint' }), rect(-W + 0.4, -D + 0.4, w - 0.8, d - 0.8, { dash: true, fill: 'none' })];
    case 'plant': {
      const r = Math.min(W, D);
      return [circle(0, 0, r * 0.45, { fill: 'paper' }), ...[0, 72, 144, 216, 288].map((a) => {
        const t = (a * Math.PI) / 180;
        return ellipse(Math.cos(t) * r * 0.55, Math.sin(t) * r * 0.55, r * 0.42, r * 0.42, { fill: 'tint' });
      })];
    }
    case 'hammock':
      return [
        line(-W, -0.4, -W, 0.4), line(W, -0.4, W, 0.4),
        line(-W, 0, -W * 0.72, 0), line(W, 0, W * 0.72, 0),
        ellipse(0, 0, W * 0.72, D * 0.85, { fill: 'tint' }),
        line(-W * 0.55, 0, W * 0.55, 0, true),
      ];

    case 'table':
      return [box()];
    case 'dining4': {
      const t = Math.min(w, d) - 2.6;
      return [...chairAt(0, -t / 2 - 0.6, 0), ...chairAt(0, t / 2 + 0.55, Math.PI), ...chairAt(-t / 2 - 0.6, 0, -Math.PI / 2), ...chairAt(t / 2 + 0.55, 0, Math.PI / 2),
        rect(-t / 2, -t / 2, t, t, { fill: 'paper' })];
    }
    case 'dining6': {
      const tw = w - 2.6, td = d - 2.6;
      return [
        ...[-1, 1].flatMap((s) => [-1, 1].flatMap((side) => chairAt((s * tw) / 4, side * (td / 2 + 0.55), side < 0 ? 0 : Math.PI))),
        ...chairAt(-tw / 2 - 0.6, 0, -Math.PI / 2), ...chairAt(tw / 2 + 0.55, 0, Math.PI / 2),
        rect(-tw / 2, -td / 2, tw, td, { fill: 'paper' }),
      ];
    }
    case 'roundTable': {
      const r = Math.min(w, d) / 2 - 1.3;
      return [...chairAt(0, -r - 0.55, 0), ...chairAt(0, r + 0.55, Math.PI), ...chairAt(-r - 0.55, 0, -Math.PI / 2), ...chairAt(r + 0.55, 0, Math.PI / 2),
        circle(0, 0, r, { fill: 'paper' })];
    }

    case 'washer':
      return [box(), circle(0, 0.15, Math.min(W, D) * 0.6), line(-W, -D + 0.35, W, -D + 0.35)];
    case 'dryer':
      return [box(), circle(0, 0.15, Math.min(W, D) * 0.6), circle(0, 0.15, Math.min(W, D) * 0.4), line(-W, -D + 0.35, W, -D + 0.35)];
    case 'laundryTub':
      return [box(), rect(-W + 0.25, -D + 0.35, w - 0.5, d - 0.6, { r: 0.15 }), circle(0, -D + 0.2, 0.08)];
  }
  return [box()];
};

/** Light wash of a colour for 'tint' fills (mix with white). */
export const tintOf = (hex: string, amount = 0.35): [number, number, number] => {
  const n = parseInt(hex.slice(1), 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return c.map((v) => Math.round(255 - (255 - v) * amount)) as [number, number, number];
};
