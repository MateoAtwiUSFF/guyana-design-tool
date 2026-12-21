// Concrete and rebar takeoff: how much concrete and reinforcing steel the
// design needs, by part (foundation, slab, walls, columns and beams), and
// what the walls would take in concrete block instead of steel framing.
//
// Rules of thumb (light residential, for estimating only; an engineer
// sets the real reinforcement):
//   slabs                 #3 bars at 12 in each way
//   strip and turndown    4 #4 bars along, #3 ties every 24 in
//   pad footings          #4 bars at 12 in each way (bottom mat)
//   columns               4 #4 bars (+2 ft into the footing), #3 ties every 8 in
//   beams                 4 #4 bars (+2 ft laps), #3 stirrups every 8 in
//   block walls           columns at corners and every 10 ft, a belt beam on
//                         top, lintels over openings, cores at the rebar filled
import { exteriorPerimeter, footprintArea, polygonArea, wallHeightOf, wallLength } from '../model/geometry';
import { pierPositions, RAISED_FT } from '../model/levels';
import type { Design, Pt } from '../model/types';
import type { Settings } from './settings';

export type BarSize = '#3' | '#4';
export const BAR_LB_PER_FT: Record<BarSize, number> = { '#3': 0.376, '#4': 0.668 };

export type ConcretePartId = 'foundation' | 'slab' | 'walls' | 'columns';

export interface ConcreteItem {
  id: string;
  label: string;
  /** What it is, e.g. "4 × 2'×2'×12\"". */
  detail: string;
  yd3: number;
  rebar: Partial<Record<BarSize, number>>; // linear feet
  /** Drawn by the user (priced in the estimate), not part of the standard house. */
  drawn: boolean;
}

export interface ConcretePart {
  id: ConcretePartId;
  label: string;
  items: ConcreteItem[];
  yd3: number;
  rebarLb: number;
}

export interface BlockEquivalent {
  wallAreaSqft: number;
  blocks: number;
  /** 42.5 kg (94 lb) bags of cement for the mortar. */
  mortarBags: number;
  columns: number;
  items: ConcreteItem[];
  yd3: number;
  rebarLb: number;
}

export interface ConcreteTakeoff {
  parts: ConcretePart[];
  yd3: number;
  m3: number;
  rebarLb: number;
  rebarKg: number;
  /** Stock lengths to buy, per bar size, with laps and waste. */
  bars: { size: BarSize; lft: number; lengths: number }[];
  block: BlockEquivalent;
}

const FT3_PER_YD3 = 27;
const yd3 = (ft3: number) => ft3 / FT3_PER_YD3;
const len = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);
const lbOf = (r: Partial<Record<BarSize, number>>) => (r['#3'] ?? 0) * BAR_LB_PER_FT['#3'] + (r['#4'] ?? 0) * BAR_LB_PER_FT['#4'];
const add = (a: Partial<Record<BarSize, number>>, b: Partial<Record<BarSize, number>>) => ({ '#3': (a['#3'] ?? 0) + (b['#3'] ?? 0), '#4': (a['#4'] ?? 0) + (b['#4'] ?? 0) });
const fmtIn = (n: number) => `${Math.round(n * 10) / 10}"`;
const fmtFt = (n: number) => `${Math.round(n * 10) / 10}'`;

/** Strip footing / turndown of `lengthFt` with a w × d inch section. */
const strip = (lengthFt: number, wIn: number, dIn: number) => ({
  ft3: lengthFt * (wIn / 12) * (dIn / 12),
  rebar: { '#4': 4 * lengthFt, '#3': (Math.ceil(lengthFt / 2) + 1) * ((2 * (wIn - 6 + dIn - 6)) / 12 + 0.5) },
});
/** Slab of `area` sq ft, `tIn` thick, #3 at 12 in each way. */
const slab = (area: number, tIn: number) => ({ ft3: area * (tIn / 12), rebar: { '#3': 2 * area } });
/** Square pad footing. */
const pad = (sizeFt: number, dIn: number) => {
  const n = Math.floor(sizeFt) + 1;
  return { ft3: sizeFt * sizeFt * (dIn / 12), rebar: { '#4': 2 * n * Math.max(0.5, sizeFt - 0.25) } };
};
/** Square column `sizeIn` on a side, `hFt` tall. */
const column = (sizeIn: number, hFt: number) => ({
  ft3: (sizeIn / 12) ** 2 * hFt,
  rebar: { '#4': 4 * (hFt + 2), '#3': (Math.ceil(hFt / (8 / 12)) + 1) * ((4 * (sizeIn - 3)) / 12 + 0.5) },
});
/** Beam `lengthFt` long. */
const beam = (lengthFt: number, wIn: number, dIn: number) => ({
  ft3: lengthFt * (wIn / 12) * (dIn / 12),
  rebar: { '#4': 4 * (lengthFt + 2), '#3': (Math.ceil(lengthFt / (8 / 12)) + 1) * ((2 * (wIn - 3 + dIn - 3)) / 12 + 0.5) },
});

const item = (id: string, label: string, detail: string, q: { ft3: number; rebar: Partial<Record<BarSize, number>> }, drawn: boolean): ConcreteItem =>
  ({ id, label, detail, yd3: yd3(q.ft3), rebar: q.rebar, drawn });

const sumQ = (qs: { ft3: number; rebar: Partial<Record<BarSize, number>> }[]) =>
  qs.reduce((acc, q) => ({ ft3: acc.ft3 + q.ft3, rebar: add(acc.rebar, q.rebar) }), { ft3: 0, rebar: {} as Partial<Record<BarSize, number>> });

/** Wall area net of openings, per kind, over all floors. */
const wallAreas = (d: Design) => {
  let ext = 0, int = 0, extLen = 0, intLen = 0, lintelLft = 0, corners = 0;
  for (const st of d.stories) {
    for (const w of st.walls) {
      const L = wallLength(w);
      const open = st.openings.filter((o) => o.wallId === w.id);
      const net = L * wallHeightOf(w, d.wallHeightFt) - open.reduce((a, o) => a + o.widthFt * o.heightFt, 0);
      if (w.exterior) { ext += net; extLen += L; } else { int += net; intLen += L; }
      lintelLft += open.reduce((a, o) => a + o.widthFt + 1.33, 0);
    }
    corners += st.walls.filter((w) => w.exterior).length;
  }
  return { ext, int, extLen, intLen, lintelLft, corners };
};

export const concreteTakeoff = (settings: Settings, d: Design): ConcreteTakeoff => {
  const c = settings.concrete;
  const cc = d.concrete;
  const ground = d.stories[0];
  const drawnTurndowns = cc?.turndowns ?? [];

  // ── Foundation ──
  const foundation: ConcreteItem[] = [];
  if (ground && ground.walls.length && !drawnTurndowns.length) {
    const perim = exteriorPerimeter(ground);
    foundation.push(item('perimeter', 'Perimeter footing', `${fmtFt(perim)} × ${fmtIn(c.perimeterFootingWidthIn)} wide × ${fmtIn(c.perimeterFootingDepthIn)} deep, under the outside walls`, strip(perim, c.perimeterFootingWidthIn, c.perimeterFootingDepthIn), false));
  }
  if (drawnTurndowns.length) {
    const q = sumQ(drawnTurndowns.map((t) => strip(len(t.a, t.b), t.widthIn, t.depthIn)));
    const total = drawnTurndowns.reduce((a, t) => a + len(t.a, t.b), 0);
    foundation.push(item('turndowns', 'Turndown footings', `${drawnTurndowns.length} runs, ${fmtFt(total)} in all`, q, true));
  }
  const footings = cc?.footings ?? [];
  if (footings.length) {
    foundation.push(item('footings', 'Square footings', footings.length === 1 ? `${fmtFt(footings[0]!.sizeFt)} square × ${fmtIn(footings[0]!.depthIn)} deep` : `${footings.length} pads`, sumQ(footings.map((f) => pad(f.sizeFt, f.depthIn))), true));
  }
  const piers = d.foundation === 'raised' && ground ? pierPositions(ground) : [];
  if (piers.length) foundation.push(item('pier-pads', 'Pier footings', `${piers.length} × 2'-6" square × 12" deep`, sumQ(piers.map(() => pad(2.5, 12))), false));

  // ── Slab ──
  const slabItems: ConcreteItem[] = [];
  if (ground && d.foundation === 'slab' && ground.walls.length) {
    const area = footprintArea(ground);
    slabItems.push(item('house-slab', 'House slab', `${Math.round(area)} sq ft × ${fmtIn(c.houseSlabIn)}`, slab(area, c.houseSlabIn), false));
  }
  if (d.foundation === 'slab') {
    const porchArea = (ground?.porches ?? []).reduce((a, p) => a + p.w * p.h, 0);
    if (porchArea > 0) slabItems.push(item('porch-slabs', 'Porch slabs', `${Math.round(porchArea)} sq ft × 4"`, slab(porchArea, 4), false));
  }
  const carportArea = (d.carports ?? []).reduce((a, p) => a + p.w * p.h, 0);
  if (carportArea > 0 && settings.carports.slabMaterialUsdPerSqft > 0) slabItems.push(item('carport-slabs', 'Carport slab', `${Math.round(carportArea)} sq ft × 4"`, slab(carportArea, 4), false));
  for (const [i, s] of (cc?.slabs ?? []).entries()) {
    const area = polygonArea(s.pts);
    slabItems.push(item(`slab-${s.id}`, `Outside slab ${i + 1}`, `${Math.round(area)} sq ft × ${fmtIn(s.thicknessIn)}`, slab(area, s.thicknessIn), true));
  }

  // ── Columns and beams ──
  const colItems: ConcreteItem[] = [];
  if (piers.length) {
    const h = RAISED_FT;
    colItems.push(item('piers', 'Piers under the house', `${piers.length} × 12" square × ${fmtFt(h)}`, sumQ(piers.map(() => column(12, h))), false));
  }
  for (const [i, col] of (cc?.columns ?? []).entries()) colItems.push(item(`col-${col.id}`, `Column ${i + 1}`, `${fmtIn(col.sizeIn)} square × ${fmtFt(col.heightFt)}`, column(col.sizeIn, col.heightFt), true));
  for (const [i, b] of (cc?.beams ?? []).entries()) {
    const L = len(b.a, b.b);
    colItems.push(item(`beam-${b.id}`, `Beam ${i + 1}`, `${fmtFt(L)} × ${fmtIn(b.widthIn)} × ${fmtIn(b.depthIn)}`, beam(L, b.widthIn, b.depthIn), true));
  }

  const part = (id: ConcretePartId, label: string, items: ConcreteItem[]): ConcretePart => ({
    id, label, items, yd3: items.reduce((a, i) => a + i.yd3, 0), rebarLb: items.reduce((a, i) => a + lbOf(i.rebar), 0),
  });
  const parts = [
    part('foundation', 'Foundation', foundation),
    part('slab', 'Slabs', slabItems),
    part('walls', 'Walls', []), // light-gauge steel: no concrete in the walls
    part('columns', 'Columns and beams', colItems),
  ];

  // ── The same walls in concrete block ──
  const wa = wallAreas(d);
  const blockFace = (c.blockLengthIn * c.blockHeightIn) / 144;
  const wallArea = wa.ext + wa.int;
  const blocks = Math.ceil((wallArea / blockFace) * (1 + c.blockWaste));
  const H = d.wallHeightFt;
  const wallCols = wa.corners + Math.floor(wa.extLen / 10);
  const blockItems: ConcreteItem[] = [
    item('block-columns', 'Columns in the walls', `${wallCols} × ${fmtIn(c.blockThicknessIn + 2)} square × ${fmtFt(H)}, at corners and about every 10 ft`, sumQ(Array.from({ length: wallCols }, () => column(c.blockThicknessIn + 2, H))), false),
    item('belt-beam', 'Belt (ring) beam', `${fmtFt(wa.extLen + wa.intLen)} × ${fmtIn(c.blockThicknessIn)} × 8" on top of the walls`, beam(wa.extLen + wa.intLen, c.blockThicknessIn, 8), false),
    item('lintels', 'Lintels', `${fmtFt(wa.lintelLft)} over the doors and windows`, beam(wa.lintelLft, c.blockThicknessIn, 6), false),
    // One reinforced core every 32 in: a #4 bar and grout.
    item('cores', 'Filled cores', 'A #4 bar in a grouted core every 32 in', { ft3: ((wa.extLen + wa.intLen) / (32 / 12)) * H * 0.2, rebar: { '#4': ((wa.extLen + wa.intLen) / (32 / 12)) * (H + 1) } }, false),
  ];
  // Mortar: about 3 bags of cement per 100 blocks (1:4 mix, 3/8 in joints).
  const mortarBags = Math.ceil((blocks / 100) * 3);
  const block: BlockEquivalent = {
    wallAreaSqft: wallArea, blocks, mortarBags, columns: wallCols, items: blockItems,
    yd3: blockItems.reduce((a, i) => a + i.yd3, 0), rebarLb: blockItems.reduce((a, i) => a + lbOf(i.rebar), 0),
  };

  const all = parts.flatMap((p) => p.items);
  const yd3Total = all.reduce((a, i) => a + i.yd3, 0) * (1 + c.concreteWaste);
  const rebar = all.reduce((a, i) => add(a, i.rebar), {} as Partial<Record<BarSize, number>>);
  const bars = (['#3', '#4'] as BarSize[]).map((size) => {
    const lft = (rebar[size] ?? 0) * (1 + c.rebarWaste);
    return { size, lft, lengths: Math.ceil(lft / c.rebarStockFt) };
  }).filter((b) => b.lft > 0);
  const rebarLb = bars.reduce((a, b) => a + b.lft * BAR_LB_PER_FT[b.size], 0);
  return { parts, yd3: yd3Total, m3: yd3Total * 0.764555, rebarLb, rebarKg: rebarLb * 0.453592, bars, block };
};

/** Price of the concrete the user drew (not the standard slab and footing, which are priced per sq ft). */
export const drawnConcreteCost = (settings: Settings, item: ConcreteItem) => {
  const c = settings.concrete;
  const v = item.yd3 * (1 + c.concreteWaste);
  const lb = lbOf(item.rebar) * (1 + c.rebarWaste);
  return { materialUsd: v * c.concreteUsdPerYd3 + lb * c.rebarUsdPerLb, laborUsd: v * c.placingLaborUsdPerYd3 + lb * c.rebarLaborUsdPerLb };
};
