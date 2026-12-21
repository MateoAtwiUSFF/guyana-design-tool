// Exports the design as a professional drawing set (PDF, 17 × 11 in):
//   A-000 cover sheet: project data, sheet index, general notes, 3D view
//   A-100 site plan: the lot, the house on it, setbacks and site data
//   A-101.. floor plans, one per floor, dimensioned, with door/window marks
//   A-201 front and rear elevations, A-202 left and right elevations
//   A-301 roof plan and door / window / room schedules
//   S-101 foundation plan with the concrete and rebar takeoff
// Every sheet has a title block down the right side.
import { jsPDF } from 'jspdf';
import type { Estimate } from '../estimator/estimate';
import { formatGyd } from '../estimator/money';
import type { Settings } from '../estimator/settings';
import { roomItem, slotItem, sidingItem, roofingItem } from '../estimator/specs';
import { FURNITURE, furnitureSize, furnitureToPlan } from '../model/catalog';
import { furnitureSymbol, tintOf } from '../model/furniture-symbol';
import {
  type Bounds, boundsOf, columnPositions, exposedRects, footprintPolygon, openingsOnWall, pointAlong, porchSides, roomArea, roomCenter, storyBounds, wallLength, isKneeWall, wallHeightOf,
} from '../model/geometry';
import { RAISED_FT, SLAB_FT, pierPositions, stairGeometry, storyElevation } from '../model/levels';
import { concreteTakeoff } from '../estimator/concrete';
import { beamStory, columnOnStory } from '../model/concrete-edit';
import { doorSymbol } from '../model/door-symbol';
import { monoEnds, monoPoint, monoSlope, PLAN_SIDES, roofTypeName, sideOverhangs } from '../model/roof';
import { boundaryEdges, buildingOutsideLot, isAutoSite, setbacks, siteBoundary, siteStats } from '../model/site';
import type { Design, Opening, PlanSide, Pt, Story, Wall } from '../model/types';

// ── Sheet layout (points; 72 pt = 1 in) ──────────────────────────────────
const W = 17 * 72, H = 11 * 72;
const M = 28; // outer margin
const TB = 190; // title block width
const AREA = { x: M + 14, y: M + 14, w: W - 2 * M - TB - 28, h: H - 2 * M - 28 };
const SCALES: [number, string][] = [[0.5, '1/2" = 1\'-0"'], [0.375, '3/8" = 1\'-0"'], [0.25, '1/4" = 1\'-0"'], [0.1875, '3/16" = 1\'-0"'], [0.125, '1/8" = 1\'-0"'], [0.09375, '3/32" = 1\'-0"'], [0.0625, '1/16" = 1\'-0"']];

/** The largest standard architectural scale that fits. Returns points per foot and its label. */
const pickScale = (wFt: number, hFt: number, boxW: number, boxH: number): [number, string] => {
  for (const [inPerFt, label] of SCALES) {
    const k = inPerFt * 72;
    if (wFt * k <= boxW && hFt * k <= boxH) return [k, label];
  }
  const k = Math.min(boxW / wFt, boxH / hFt);
  return [k, 'NTS'];
};

export const ftIn = (ft: number) => {
  const neg = ft < 0;
  const inches = Math.round(Math.abs(ft) * 12);
  return `${neg ? '-' : ''}${Math.floor(inches / 12)}'-${inches % 12}"`;
};

interface Ctx {
  doc: jsPDF;
  design: Design;
  settings: Settings;
  estimate: Estimate;
  date: string;
  sheets: { number: string; title: string }[];
}

// ── Drawing helpers ──────────────────────────────────────────────────────
const lw = (c: Ctx, w: number) => c.doc.setLineWidth(w);
const poly = (c: Ctx, pts: Pt[], style: 'S' | 'F' | 'FD' = 'S') => {
  if (pts.length < 2) return;
  const d = pts.slice(1).map((p, i) => [p.x - pts[i]!.x, p.y - pts[i]!.y]);
  c.doc.lines(d, pts[0]!.x, pts[0]!.y, [1, 1], style, true);
};
const dashed = (c: Ctx, on: boolean, pattern: number[] = [4, 3]) => c.doc.setLineDashPattern(on ? pattern : [], 0);
const text = (c: Ctx, s: string, x: number, y: number, size = 8, opts: { align?: 'left' | 'center' | 'right'; bold?: boolean; angle?: number } = {}) => {
  c.doc.setFont('helvetica', opts.bold ? 'bold' : 'normal');
  c.doc.setFontSize(size);
  c.doc.text(s, x, y, { align: opts.align ?? 'left', angle: opts.angle });
};
const arc = (c: Ctx, cx: number, cy: number, r: number, a0: number, a1: number) => {
  const pts: Pt[] = [];
  const n = 16;
  for (let i = 0; i <= n; i++) {
    const a = a0 + ((a1 - a0) * i) / n;
    pts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r });
  }
  for (let i = 0; i < n; i++) c.doc.line(pts[i]!.x, pts[i]!.y, pts[i + 1]!.x, pts[i + 1]!.y);
};

/** View title under a drawing: numbered bubble, title, scale. */
const viewTitle = (c: Ctx, n: number, title: string, scale: string, x: number, y: number) => {
  lw(c, 0.8);
  c.doc.circle(x + 9, y, 9, 'S');
  text(c, String(n), x + 9, y + 3, 9, { align: 'center', bold: true });
  text(c, title.toUpperCase(), x + 24, y - 1, 10, { bold: true });
  c.doc.line(x + 24, y + 2, x + 24 + Math.max(150, title.length * 6.5), y + 2);
  text(c, `Scale: ${scale}`, x + 24, y + 11, 7);
};

/** A dimension line with ticks and the length written above it. */
const dim = (c: Ctx, a: Pt, b: Pt, label: string, offset: number) => {
  const L = Math.hypot(b.x - a.x, b.y - a.y);
  if (L < 6) return;
  const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L;
  const nx = -uy * offset, ny = ux * offset;
  const A = { x: a.x + nx, y: a.y + ny }, B = { x: b.x + nx, y: b.y + ny };
  lw(c, 0.35);
  c.doc.setDrawColor(90, 90, 90);
  c.doc.line(a.x + nx * 0.15, a.y + ny * 0.15, A.x + nx * 0.12, A.y + ny * 0.12);
  c.doc.line(b.x + nx * 0.15, b.y + ny * 0.15, B.x + nx * 0.12, B.y + ny * 0.12);
  c.doc.line(A.x, A.y, B.x, B.y);
  for (const p of [A, B]) c.doc.line(p.x - 2.5 * (ux + uy) / 1.4, p.y - 2.5 * (uy - ux) / 1.4, p.x + 2.5 * (ux + uy) / 1.4, p.y + 2.5 * (uy - ux) / 1.4);
  c.doc.setDrawColor(0, 0, 0);
  const angle = Math.abs(ux) > Math.abs(uy) ? 0 : 90;
  const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
  if (angle === 0) text(c, label, mx, my - 2.5, 6.5, { align: 'center' });
  else text(c, label, mx - 2.5, my, 6.5, { align: 'center', angle: 90 });
};

// ── Title block ──────────────────────────────────────────────────────────
const titleBlock = (c: Ctx, number: string, title: string, scale: string) => {
  const { doc } = c;
  const x = W - M - TB, y = M, h = H - 2 * M;
  lw(c, 1.2);
  doc.rect(M, M, W - 2 * M, h); // sheet border
  lw(c, 0.8);
  doc.line(x, y, x, y + h);
  let cy = y + 14;
  text(c, 'FRAMES AND SUPPLIES', x + TB / 2, cy + 10, 12, { align: 'center', bold: true });
  text(c, '(GUYANA) INC.', x + TB / 2, cy + 24, 12, { align: 'center', bold: true });
  text(c, 'A US Frame Factory company', x + TB / 2, cy + 37, 7.5, { align: 'center' });
  text(c, 'Cove and John, East Coast Demerara', x + TB / 2, cy + 48, 7, { align: 'center' });
  text(c, 'guyanaframe.com', x + TB / 2, cy + 59, 7, { align: 'center' });
  cy += 72;
  const row = (label: string, value: string, height = 34, size = 9.5) => {
    doc.line(x, cy, x + TB, cy);
    text(c, label.toUpperCase(), x + 6, cy + 9, 6);
    const lines = doc.splitTextToSize(value, TB - 12) as string[];
    lines.slice(0, 3).forEach((l, i) => text(c, l, x + TB / 2, cy + 21 + i * (size + 2), size, { align: 'center' }));
    cy += height;
  };
  row('Project', c.design.name || 'House design', 44, 11);
  row('Client', '', 28);
  row('Site address', '', 28);
  row('Building', `${Math.round(c.estimate.stats.floorAreaSqft).toLocaleString()} sq ft · ${c.design.stories.filter((s) => s.walls.length).length} ${c.design.stories.length === 1 ? 'storey' : 'storeys'} · light-gauge steel frame`, 40, 8);
  row('Drawn by', 'House Designer (guyanaframe.com)', 30, 8);
  row('Date', c.date, 28);
  row('Scale', scale, 28);
  row('Sheet title', title, 48, 11);
  // Notes and the sheet number at the bottom.
  const bottom = y + h;
  const notesTop = bottom - 150;
  doc.line(x, cy, x + TB, cy);
  doc.line(x, notesTop, x + TB, notesTop);
  const note = doc.splitTextToSize('PRELIMINARY: NOT FOR CONSTRUCTION. Verify all dimensions on site. Structural design to be certified by a qualified engineer. Prices shown are estimates, subject to contractor.', TB - 12) as string[];
  note.forEach((l, i) => text(c, l, x + 6, notesTop + 12 + i * 8, 6.5));
  doc.line(x, bottom - 70, x + TB, bottom - 70);
  text(c, 'SHEET', x + 6, bottom - 60, 6);
  text(c, number, x + TB / 2, bottom - 26, 30, { align: 'center', bold: true });
  text(c, `${c.sheets.findIndex((s) => s.number === number) + 1} of ${c.sheets.length}`, x + TB / 2, bottom - 10, 7, { align: 'center' });
};

// ── Openings: marks for the schedules ────────────────────────────────────
interface Marked { o: Opening; wall: Wall; story: number; mark: string }

const openingMarks = (design: Design): { list: Marked[]; windows: Map<string, Marked[]>; doors: Map<string, Marked[]> } => {
  const list: Marked[] = [];
  const wKey = (o: Opening) => `${o.style ?? 'sliding'}|${o.widthFt}|${o.heightFt}|${o.sillFt}`;
  const dKey = (o: Opening, w: Wall) => `${o.style ?? 'single'}|${o.widthFt}|${o.heightFt}|${w.exterior ? 'ext' : 'int'}`;
  const windows = new Map<string, Marked[]>(), doors = new Map<string, Marked[]>();
  design.stories.forEach((st, si) => {
    for (const o of st.openings) {
      const wall = st.walls.find((w) => w.id === o.wallId);
      if (!wall) continue;
      const map = o.kind === 'window' ? windows : doors;
      const key = o.kind === 'window' ? wKey(o) : dKey(o, wall);
      if (!map.has(key)) map.set(key, []);
      const m: Marked = { o, wall, story: si, mark: '' };
      map.get(key)!.push(m);
      list.push(m);
    }
  });
  let i = 1;
  for (const group of windows.values()) { const mark = `W${String(i++).padStart(2, '0')}`; group.forEach((m) => { m.mark = mark; }); }
  i = 1;
  for (const group of doors.values()) { const mark = `D${String(i++).padStart(2, '0')}`; group.forEach((m) => { m.mark = mark; }); }
  return { list, windows, doors };
};

// ── Floor plan ───────────────────────────────────────────────────────────
const planExtents = (design: Design, story: Story, si: number): Bounds | null => {
  const pts: Pt[] = story.walls.flatMap((w) => [w.a, w.b]);
  for (const p of story.porches ?? []) pts.push({ x: p.x, y: p.y }, { x: p.x + p.w, y: p.y + p.h });
  if (si === 0) for (const p of design.carports ?? []) pts.push({ x: p.x, y: p.y }, { x: p.x + p.w, y: p.y + p.h });
  if (si === 0) for (const sl of design.concrete?.slabs ?? []) pts.push(...sl.pts);
  for (const s of design.stairs ?? []) {
    if (s.from < 0 ? si !== 0 : s.from !== si && s.from + 1 !== si) continue;
    const r = stairGeometry(design, s).rect;
    pts.push({ x: r.x, y: r.y }, { x: r.x + r.w, y: r.y + r.h });
  }
  if (!pts.length) return null;
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const minX = Math.min(...xs), minY = Math.min(...ys), maxX = Math.max(...xs), maxY = Math.max(...ys);
  return { minX, minY, maxX, maxY, width: maxX - minX, depth: maxY - minY };
};

const floorPlanSheet = (c: Ctx, si: number, number: string, marks: Map<Opening, string>) => {
  const { doc, design } = c;
  const story = design.stories[si]!;
  const ext = planExtents(design, story, si);
  const title = si === 0 ? 'Ground floor plan' : si === 1 ? 'First floor plan' : `Floor ${si + 1} plan`;
  if (!ext) return;
  const pad = 8; // ft around for dimensions
  const [k, scaleLabel] = pickScale(ext.width + pad * 2, ext.depth + pad * 2, AREA.w, AREA.h - 40);
  const ox = AREA.x + (AREA.w - (ext.width + pad * 2) * k) / 2 + pad * k;
  const oy = AREA.y + (AREA.h - 40 - (ext.depth + pad * 2) * k) / 2 + pad * k;
  const P = (p: Pt): Pt => ({ x: ox + (p.x - ext.minX) * k, y: oy + (p.y - ext.minY) * k });

  // Outside concrete slabs on the ground floor.
  if (si === 0 && design.concrete?.slabs?.length) {
    doc.setFillColor(236, 234, 229);
    doc.setDrawColor(130, 130, 130);
    lw(c, 0.5);
    for (const sl of design.concrete.slabs) {
      poly(c, [...sl.pts, sl.pts[0]!].map(P), 'FD');
      const m = P({ x: sl.pts.reduce((a, q) => a + q.x, 0) / sl.pts.length, y: sl.pts.reduce((a, q) => a + q.y, 0) / sl.pts.length });
      text(c, `CONCRETE ${sl.thicknessIn}"`, m.x, m.y + 2, 6.5, { align: 'center' });
    }
    doc.setDrawColor(0, 0, 0);
  }

  // Furniture and fixtures, light, under the room names.
  doc.setDrawColor(150, 150, 150);
  lw(c, 0.35);
  for (const f of [...story.furniture].sort((x, y) => Number(y.kind === 'rug') - Number(x.kind === 'rug'))) {
    const sz = furnitureSize(f);
    const at = (u: number, v: number) => P(furnitureToPlan(f, u, v));
    const tint = tintOf(FURNITURE[f.kind].color, 0.18);
    for (const part of furnitureSymbol(f.kind, sz.w, sz.d)) {
      const fill = 'fill' in part ? part.fill : undefined;
      if (fill === 'paper') doc.setFillColor(255, 255, 255);
      else if (fill === 'tint') doc.setFillColor(...tint);
      const style = fill && fill !== 'none' ? 'FD' : 'S';
      dashed(c, !!part.dash, [2, 1.5]);
      if (part.t === 'rect') poly(c, [at(part.x, part.y), at(part.x + part.w, part.y), at(part.x + part.w, part.y + part.h), at(part.x, part.y + part.h), at(part.x, part.y)], style);
      else if (part.t === 'ellipse') poly(c, Array.from({ length: 25 }, (_, i) => at(part.cx + part.rx * Math.cos((i / 24) * 2 * Math.PI), part.cy + part.ry * Math.sin((i / 24) * 2 * Math.PI))), style);
      else if (part.t === 'line') { const p1 = at(part.x1, part.y1), p2 = at(part.x2, part.y2); doc.line(p1.x, p1.y, p2.x, p2.y); }
      else poly(c, [...part.pts, ...(part.closed ? [part.pts[0]!] : [])].map(([u, v]) => at(u, v)), part.closed ? style : 'S');
    }
  }
  dashed(c, false);
  doc.setDrawColor(0, 0, 0);
  doc.setFillColor(255, 255, 255);

  // Rooms: name and area.
  for (const r of story.rooms) {
    const cpt = P(roomCenter(r));
    text(c, r.name.toUpperCase(), cpt.x, cpt.y, 7.5, { align: 'center', bold: true });
    text(c, `${Math.round(roomArea(r))} sq ft`, cpt.x, cpt.y + 9, 6.5, { align: 'center' });
  }

  // Galleries, porches and carports: dashed outlines.
  dashed(c, true);
  lw(c, 0.6);
  for (const p of story.porches ?? []) {
    const a = P({ x: p.x, y: p.y });
    doc.rect(a.x, a.y, p.w * k, p.h * k);
    text(c, (si === 0 ? (design.foundation === 'raised' ? 'GALLERY' : 'PORCH') : 'BALCONY'), a.x + (p.w * k) / 2, a.y + (p.h * k) / 2 + 2, 7, { align: 'center' });
  }
  if (si === 0) for (const cp of design.carports ?? []) {
    const a = P({ x: cp.x, y: cp.y });
    doc.rect(a.x, a.y, cp.w * k, cp.h * k);
    text(c, 'CARPORT', a.x + (cp.w * k) / 2, a.y + (cp.h * k) / 2, 7, { align: 'center' });
  }
  dashed(c, false);

  // Stairs.
  for (const s of design.stairs ?? []) {
    if (s.from < 0 ? si !== 0 : s.from !== si && s.from + 1 !== si) continue;
    const g = stairGeometry(design, s);
    lw(c, 0.5);
    if (g.landing) { const a = P(g.landing); doc.rect(a.x, a.y, g.landing.w * k, g.landing.h * k); }
    for (const f of g.flights) {
      const n = { x: -f.dir.y, y: f.dir.x }, hw = f.width / 2;
      const at = (t: number, q: number) => P({ x: f.start.x + f.dir.x * t + n.x * q, y: f.start.y + f.dir.y * t + n.y * q });
      poly(c, [at(0, -hw), at(0, hw), at(f.run, hw), at(f.run, -hw)]);
      for (let i = 1; i < f.risers; i++) { const a = at((i * f.run) / f.risers, -hw), b = at((i * f.run) / f.risers, hw); doc.line(a.x, a.y, b.x, b.y); }
      const tip = at(0.4, 0), tail = at(f.run - 0.4, 0);
      doc.line(tail.x, tail.y, tip.x, tip.y);
      doc.circle(tip.x, tip.y, 1.5, 'F');
    }
    const cpt = P({ x: g.rect.x + g.rect.w / 2, y: g.rect.y + g.rect.h / 2 });
    text(c, s.from >= 0 && s.from + 1 === si ? 'DN' : 'UP', cpt.x, cpt.y, 6.5, { align: 'center', bold: true });
  }

  // Walls: solid poché with openings cut out.
  doc.setFillColor(60, 60, 60);
  for (const w of story.walls) {
    const L = wallLength(w);
    const knee = isKneeWall(w, design.wallHeightFt);
    const t = w.exterior ? 0.5 : knee ? 0.3 : 0.35;
    const ext0 = w.exterior ? t / 2 : 0;
    const ux = (w.b.x - w.a.x) / (L || 1), uy = (w.b.y - w.a.y) / (L || 1);
    const nx = -uy, ny = ux;
    const ops = openingsOnWall(story, w.id).sort((a, b) => a.offsetFt - b.offsetFt);
    const pieces: [number, number][] = [];
    let cur = -ext0;
    for (const o of ops) {
      const s0 = o.offsetFt - o.widthFt / 2, s1 = o.offsetFt + o.widthFt / 2;
      if (s0 > cur) pieces.push([cur, s0]);
      cur = Math.max(cur, s1);
    }
    if (cur < L + ext0) pieces.push([cur, L + ext0]);
    if (knee) doc.setFillColor(175, 175, 175);
    for (const [s0, s1] of pieces) {
      const q = (s: number, side: number) => P({ x: w.a.x + ux * s + nx * side * t / 2, y: w.a.y + uy * s + ny * side * t / 2 });
      poly(c, [q(s0, -1), q(s1, -1), q(s1, 1), q(s0, 1)], 'F');
    }
    if (knee) {
      // Knee wall: lighter, outlined, with its height noted beside it.
      doc.setFillColor(60, 60, 60);
      lw(c, 0.35);
      const q = (s: number, side: number) => P({ x: w.a.x + ux * s + nx * side * t / 2, y: w.a.y + uy * s + ny * side * t / 2 });
      poly(c, [q(0, -1), q(L, -1), q(L, 1), q(0, 1)], 'S');
      if (L > 1.5) {
        // Written along the wall, beside it, reading left to right or bottom to top.
        const label = `${ftIn(wallHeightOf(w, design.wallHeightFt))} KNEE WALL`;
        const m = P({ x: w.a.x + ux * L / 2 - nx * (t / 2 + 0.7), y: w.a.y + uy * L / 2 - ny * (t / 2 + 0.7) });
        const pa = P(w.a), pb = P(w.b);
        let deg = (-Math.atan2(pb.y - pa.y, pb.x - pa.x) * 180) / Math.PI;
        if (deg <= -90) deg += 180;
        if (deg > 90) deg -= 180;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(5.5);
        const half = doc.getTextWidth(label) / 2, r = (-deg * Math.PI) / 180;
        text(c, label, m.x - Math.cos(r) * half, m.y - Math.sin(r) * half, 5.5, { angle: deg });
      }
    }
    // Openings.
    lw(c, 0.45);
    for (const o of ops) {
      const s0 = o.offsetFt - o.widthFt / 2, s1 = o.offsetFt + o.widthFt / 2;
      const q = (s: number, side: number) => P({ x: w.a.x + ux * s + nx * side * t / 2, y: w.a.y + uy * s + ny * side * t / 2 });
      // jambs
      for (const s of [s0, s1]) { const a = q(s, -1), b = q(s, 1); doc.line(a.x, a.y, b.x, b.y); }
      if (o.kind === 'window') {
        for (const side of [-0.35, 0, 0.35]) { const a = q(s0, side), b = q(s1, side); doc.line(a.x, a.y, b.x, b.y); }
      } else {
        // Door: solid leaf (or leaves) open at 90° with a thin swing arc;
        // sliding doors show two overlapping panels in the wall.
        const sym = doorSymbol(w, o, t);
        doc.setFillColor(0, 0, 0);
        for (const l of sym.leaves) {
          poly(c, l.leaf.map(P), 'F');
          const h = P(l.hinge), tip = P(l.tip), cl = P(l.closed);
          const a0 = Math.atan2(tip.y - h.y, tip.x - h.x);
          let da = Math.atan2(cl.y - h.y, cl.x - h.x) - a0;
          while (da > Math.PI) da -= 2 * Math.PI;
          while (da < -Math.PI) da += 2 * Math.PI;
          lw(c, 0.3);
          arc(c, h.x, h.y, l.radius * k, a0, a0 + da);
          lw(c, 0.45);
        }
        for (const pts of sym.panels) poly(c, pts.map(P), 'F');
        for (const st of sym.strokes) {
          const pts = st.pts.map(P);
          lw(c, st.heavy ? 0.9 : 0.3);
          if (st.dashed) doc.setLineDashPattern([1.2, 0.9], 0);
          for (let i = 1; i < pts.length; i++) doc.line(pts[i - 1]!.x, pts[i - 1]!.y, pts[i]!.x, pts[i]!.y);
          if (st.dashed) doc.setLineDashPattern([], 0);
          lw(c, 0.45);
        }
      }
      // Mark tag outside the wall.
      const mark = marks.get(o);
      if (mark) {
        const side = w.exterior ? -1 : 1;
        const m = P({ x: w.a.x + ux * o.offsetFt + nx * side * (t / 2 + 1.6), y: w.a.y + uy * o.offsetFt + ny * side * (t / 2 + 1.6) });
        lw(c, 0.4);
        if (o.kind === 'window') {
          poly(c, [{ x: m.x - 8, y: m.y }, { x: m.x - 4, y: m.y - 5 }, { x: m.x + 4, y: m.y - 5 }, { x: m.x + 8, y: m.y }, { x: m.x + 4, y: m.y + 5 }, { x: m.x - 4, y: m.y + 5 }]);
        } else {
          doc.circle(m.x, m.y, 6, 'S');
        }
        text(c, mark, m.x, m.y + 2, 5.5, { align: 'center', bold: true });
      }
    }
  }

  // Concrete columns (solid) and beams overhead (long dashes).
  const cc = design.concrete;
  if (cc) {
    dashed(c, true, [8, 2]);
    lw(c, 0.5);
    for (const bm of (cc.beams ?? []).filter((x) => beamStory(design, x.topFt) === si)) {
      poly(c, [...bandPts(bm.a, bm.b, bm.widthIn / 12), bandPts(bm.a, bm.b, bm.widthIn / 12)[0]!].map(P));
    }
    dashed(c, false);
    doc.setFillColor(60, 60, 60);
    for (const col of (cc.columns ?? []).filter((x) => columnOnStory(design, x.heightFt, si))) {
      const h = col.sizeIn / 24;
      const a = P({ x: col.x - h, y: col.y - h });
      doc.rect(a.x, a.y, 2 * h * k, 2 * h * k, 'F');
    }
  }

  // Dimensions: overall and chained along each side of the outline.
  const b = storyBounds(story);
  if (b) {
    const xsTop = new Set<number>([b.minX, b.maxX]), ysSide = new Set<number>([b.minY, b.maxY]);
    for (const w of story.walls) for (const p of [w.a, w.b]) {
      if (p.x > b.minX + 0.2 && p.x < b.maxX - 0.2 && (Math.abs(p.y - b.minY) < 0.3 || Math.abs(p.y - b.maxY) < 0.3)) xsTop.add(Math.round(p.x * 100) / 100);
      if (p.y > b.minY + 0.2 && p.y < b.maxY - 0.2 && (Math.abs(p.x - b.minX) < 0.3 || Math.abs(p.x - b.maxX) < 0.3)) ysSide.add(Math.round(p.y * 100) / 100);
    }
    const xs = [...xsTop].sort((a, z) => a - z), ys = [...ysSide].sort((a, z) => a - z);
    const top = Math.min(ext.minY, b.minY), left = Math.min(ext.minX, b.minX);
    for (let i = 0; i < xs.length - 1; i++) dim(c, P({ x: xs[i]!, y: top }), P({ x: xs[i + 1]!, y: top }), ftIn(xs[i + 1]! - xs[i]!), -(2.5 * k + 6));
    dim(c, P({ x: b.minX, y: top }), P({ x: b.maxX, y: top }), ftIn(b.width), -(2.5 * k + 22));
    for (let i = 0; i < ys.length - 1; i++) dim(c, P({ x: left, y: ys[i + 1]! }), P({ x: left, y: ys[i]! }), ftIn(ys[i + 1]! - ys[i]!), -(2.5 * k + 6));
    dim(c, P({ x: left, y: b.maxY }), P({ x: left, y: b.minY }), ftIn(b.depth), -(2.5 * k + 22));
  }

  // North arrow.
  const na = { x: AREA.x + AREA.w - 30, y: AREA.y + 30 };
  lw(c, 0.8);
  doc.circle(na.x, na.y, 14, 'S');
  poly(c, [{ x: na.x, y: na.y - 13 }, { x: na.x + 5, y: na.y + 8 }, { x: na.x, y: na.y + 4 }, { x: na.x - 5, y: na.y + 8 }], 'FD');
  text(c, 'N', na.x, na.y - 17, 8, { align: 'center', bold: true });

  viewTitle(c, 1, title, scaleLabel, AREA.x, AREA.y + AREA.h - 18);
  titleBlock(c, number, title, scaleLabel);
};

// ── Site plan ────────────────────────────────────────────────────────────
const sqft = (n: number) => `${Math.round(n).toLocaleString()} sq ft`;

/**
 * Text centred on (x, y), turned `deg` counter-clockwise. jsPDF does not turn
 * its own centring with the text, so start from the left end ourselves.
 */
const textCentred = (c: Ctx, s: string, x: number, y: number, deg: number, size: number, bold = false) => {
  c.doc.setFont('helvetica', bold ? 'bold' : 'normal');
  c.doc.setFontSize(size);
  const w = c.doc.getTextWidth(s);
  const r = (deg * Math.PI) / 180;
  const along = { x: Math.cos(r), y: -Math.sin(r) }, down = { x: Math.sin(r), y: Math.cos(r) };
  const h = size * 0.35;
  c.doc.text(s, x - (along.x * w) / 2 + down.x * h, y - (along.y * w) / 2 + down.y * h, { angle: deg });
};

const siteSheet = (c: Ctx, number: string) => {
  const { doc, design } = c;
  const lot = siteBoundary(design);
  const auto = isAutoSite(design);
  const lb = boundsOf(lot);
  if (!lb) return;
  // Drawing on the left, site data on the right.
  const dataW = 200;
  const box = { x: AREA.x, y: AREA.y, w: AREA.w - dataW - 16, h: AREA.h - 40 };
  const pad = 12; // ft around the lot for labels
  const [k, scaleLabel] = pickScale(lb.width + pad * 2, lb.depth + pad * 2, box.w, box.h);
  const ox = box.x + (box.w - (lb.width + pad * 2) * k) / 2 + pad * k;
  const oy = box.y + (box.h - (lb.depth + pad * 2) * k) / 2 + pad * k;
  const P = (p: Pt): Pt => ({ x: ox + (p.x - lb.minX) * k, y: oy + (p.y - lb.minY) * k });

  // Lot: light fill, property line (long dash, short dash), corner marks.
  doc.setFillColor(240, 246, 240);
  poly(c, lot.map(P), 'F');
  lw(c, 1.4);
  dashed(c, true, [14, 3, 3, 3]);
  poly(c, [...lot, lot[0]!].map(P));
  dashed(c, false);
  for (const p of lot) { const q = P(p); lw(c, 0.6); doc.circle(q.x, q.y, 2.2, 'S'); }

  // Each side's length, outside the lot, along the line.
  let area2 = 0;
  lot.forEach((p, i) => { const q = lot[(i + 1) % lot.length]!; area2 += p.x * q.y - q.x * p.y; });
  const outSign = area2 > 0 ? -1 : 1;
  for (const { a, b, length } of boundaryEdges(lot)) {
    if (length < 1) continue;
    const A = P(a), B = P(b);
    const ux = (B.x - A.x) / Math.hypot(B.x - A.x, B.y - A.y), uy = (B.y - A.y) / Math.hypot(B.x - A.x, B.y - A.y);
    const nx = -uy * outSign, ny = ux * outSign;
    // Keep the text upright.
    let ang = (Math.atan2(uy, ux) * 180) / Math.PI;
    if (ang >= 89.9) ang -= 180;
    if (ang < -90.1) ang += 180;
    const mx = (A.x + B.x) / 2 + nx * 8, my = (A.y + B.y) / 2 + ny * 8;
    // jsPDF turns text counter-clockwise; the page's y axis points down.
    textCentred(c, ftIn(length), mx, my, -ang, 7.5, true);
  }

  // The building: covered ground (galleries, carports) dashed, house filled, roof edge dashed.
  dashed(c, true);
  lw(c, 0.6);
  const ground = design.stories[0];
  for (const p of ground?.porches ?? []) { const a = P({ x: p.x, y: p.y }); doc.rect(a.x, a.y, p.w * k, p.h * k); }
  for (const cp of design.carports ?? []) {
    const a = P({ x: cp.x, y: cp.y });
    doc.rect(a.x, a.y, cp.w * k, cp.h * k);
    if (cp.w * k > 40) text(c, 'CARPORT', a.x + (cp.w * k) / 2, a.y + (cp.h * k) / 2 + 2, 6, { align: 'center' });
  }
  dashed(c, false);
  for (const st of design.stairs ?? []) {
    if (st.from >= 0) continue;
    const r = stairGeometry(design, st).rect;
    const a = P({ x: r.x, y: r.y });
    lw(c, 0.5);
    doc.rect(a.x, a.y, r.w * k, r.h * k);
  }
  design.stories.forEach((st, si) => {
    const fp = footprintPolygon(st);
    if (!fp) return;
    if (si === 0) {
      doc.setFillColor(205, 205, 205);
      lw(c, 1.6);
      poly(c, [...fp, fp[0]!].map(P), 'FD');
    } else {
      lw(c, 0.6);
      poly(c, [...fp, fp[0]!].map(P));
    }
  });
  // Roof edge (eaves) of the top floor.
  const top = [...design.stories].reverse().find((st) => st.walls.length);
  const rb = top && mainRoofBounds(top);
  if (rb && design.roof.type !== 'flat') {
    const o = sideOverhangs(design.roof);
    const e = [{ x: rb.minX - o.left, y: rb.minY - o.back }, { x: rb.maxX + o.right, y: rb.minY - o.back }, { x: rb.maxX + o.right, y: rb.maxY + o.front }, { x: rb.minX - o.left, y: rb.maxY + o.front }];
    lw(c, 0.4);
    dashed(c, true, [2, 2]);
    poly(c, [...e, e[0]!].map(P));
    dashed(c, false);
  }
  const fp0 = ground && footprintPolygon(ground);
  const fb = fp0 && boundsOf(fp0);
  if (fb) {
    const cpt = P({ x: fb.minX + fb.width / 2, y: fb.minY + fb.depth / 2 });
    text(c, 'PROPOSED HOUSE', cpt.x, cpt.y - 2, 7.5, { align: 'center', bold: true });
    text(c, `${design.stories.filter((s) => s.walls.length).length} storey · ${sqft(c.estimate.stats.floorAreaSqft)}`, cpt.x, cpt.y + 8, 6.5, { align: 'center' });
  }

  // Setbacks: building to lot line.
  for (const sb of setbacks(design, lot)) {
    if (sb.ft < 0.5) continue;
    const a = P(sb.from), b = P(sb.to);
    lw(c, 0.35);
    c.doc.setDrawColor(90, 90, 90);
    c.doc.line(a.x, a.y, b.x, b.y);
    for (const q of [a, b]) c.doc.line(q.x - 2, q.y + 2, q.x + 2, q.y - 2);
    c.doc.setDrawColor(0, 0, 0);
    const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    if (Math.abs(b.x - a.x) > Math.abs(b.y - a.y)) textCentred(c, ftIn(sb.ft), mx, my - 5, 0, 6.5);
    else textCentred(c, ftIn(sb.ft), mx - 5, my, 90, 6.5);
  }

  // Front: the road side (bottom of the plan).
  text(c, 'FRONT (ROAD SIDE)', P({ x: lb.minX + lb.width / 2, y: lb.maxY }).x, P({ x: 0, y: lb.maxY }).y + 22, 8, { align: 'center', bold: true });

  // North arrow: plan north (the top of the sheet).
  const na = { x: box.x + box.w - 24, y: box.y + 26 };
  lw(c, 0.8);
  doc.circle(na.x, na.y, 14, 'S');
  doc.setFillColor(0, 0, 0);
  poly(c, [{ x: na.x, y: na.y - 13 }, { x: na.x + 5, y: na.y + 8 }, { x: na.x, y: na.y + 4 }, { x: na.x - 5, y: na.y + 8 }], 'FD');
  text(c, 'N', na.x, na.y - 17, 8, { align: 'center', bold: true });
  text(c, 'PLAN NORTH', na.x, na.y + 24, 5.5, { align: 'center' });

  // Site data.
  const st = siteStats(design, lot);
  const sb = Object.fromEntries(setbacks(design, lot).map((x) => [x.side, x.ft]));
  const dx = AREA.x + AREA.w - dataW;
  let y = AREA.y + 10;
  text(c, 'SITE DATA', dx, y, 10, { bold: true });
  y += 16;
  const rows: [string, string][] = [
    ['Lot area', `${sqft(st.lotSqft)} (${st.lotAcres.toFixed(3)} acre)`],
    ['Lot sides', `${lot.length} · perimeter ${ftIn(boundaryEdges(lot).reduce((s, e) => s + e.length, 0))}`],
    ['Ground covered', `${sqft(st.coveredSqft)} (house, galleries, carports)`],
    ['Site coverage', `${(st.coverage * 100).toFixed(1)}%`],
    ['Setback, front', sb.front !== undefined ? ftIn(sb.front) : '—'],
    ['Setback, back', sb.back !== undefined ? ftIn(sb.back) : '—'],
    ['Setback, left', sb.left !== undefined ? ftIn(sb.left) : '—'],
    ['Setback, right', sb.right !== undefined ? ftIn(sb.right) : '—'],
  ];
  for (const [k2, v] of rows) {
    text(c, k2, dx, y, 7.5, { bold: true });
    const lines = doc.splitTextToSize(v, dataW - 78) as string[];
    lines.forEach((l, i) => text(c, l, dx + 78, y + i * 9, 7.5));
    y += 9 * Math.max(1, lines.length) + 4;
  }
  y += 8;
  text(c, 'LEGEND', dx, y, 9, { bold: true });
  y += 12;
  lw(c, 1.2); dashed(c, true, [10, 2.5, 2.5, 2.5]); doc.line(dx, y - 3, dx + 30, y - 3); dashed(c, false);
  text(c, 'Property line', dx + 38, y, 7);
  y += 12;
  doc.setFillColor(205, 205, 205); lw(c, 1.2); doc.rect(dx, y - 7, 30, 7, 'FD');
  text(c, 'House (ground floor)', dx + 38, y, 7);
  y += 12;
  lw(c, 0.6); dashed(c, true); doc.rect(dx, y - 7, 30, 7); dashed(c, false);
  text(c, 'Gallery, porch or carport', dx + 38, y, 7);
  y += 12;
  lw(c, 0.4); dashed(c, true, [2, 2]); doc.line(dx, y - 3, dx + 30, y - 3); dashed(c, false);
  text(c, 'Roof edge (eaves)', dx + 38, y, 7);
  y += 18;
  const notes = [
    auto
      ? 'Boundary is an automatic placeholder around the house, not your land. Draw your lot with the Land tool (advanced mode) or replace it with the surveyed plan.'
      : 'Boundary as drawn in the House Designer. Confirm every side against the land surveyor\'s plan before building.',
    'Setbacks are measured from the walls, galleries, carports and stairs to the property line. Confirm required setbacks with the local authority (CH&PA or NDC).',
  ];
  if (buildingOutsideLot(design, lot)) notes.unshift('WARNING: part of the building is outside the property line.');
  for (const n of notes) {
    const lines = doc.splitTextToSize(n, dataW) as string[];
    lines.forEach((l, i) => text(c, l, dx, y + i * 8.5, 6.8, { bold: n.startsWith('WARNING') }));
    y += lines.length * 8.5 + 6;
  }

  viewTitle(c, 1, 'Site plan', scaleLabel, AREA.x, AREA.y + AREA.h - 18);
  titleBlock(c, number, 'Site plan', scaleLabel);
};

// ── Foundation and concrete ──────────────────────────────────────────────
/** A band of `wFt` along a segment, as four corners. */
const bandPts = (a: Pt, b: Pt, wFt: number): Pt[] => {
  const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const nx = (-(b.y - a.y) / L) * (wFt / 2), ny = ((b.x - a.x) / L) * (wFt / 2);
  return [{ x: a.x + nx, y: a.y + ny }, { x: b.x + nx, y: b.y + ny }, { x: b.x - nx, y: b.y - ny }, { x: a.x - nx, y: a.y - ny }];
};

const foundationSheet = (c: Ctx, number: string) => {
  const { doc, design, settings } = c;
  const ground = design.stories[0];
  const cc = design.concrete;
  const t = concreteTakeoff(settings, design);
  const pts: Pt[] = [...(ground?.walls.flatMap((w) => [w.a, w.b]) ?? [])];
  for (const p of ground?.porches ?? []) pts.push({ x: p.x, y: p.y }, { x: p.x + p.w, y: p.y + p.h });
  for (const p of design.carports ?? []) pts.push({ x: p.x, y: p.y }, { x: p.x + p.w, y: p.y + p.h });
  for (const sl of cc?.slabs ?? []) pts.push(...sl.pts);
  for (const col of cc?.columns ?? []) pts.push({ x: col.x, y: col.y });
  for (const f of cc?.footings ?? []) pts.push({ x: f.x - f.sizeFt / 2, y: f.y - f.sizeFt / 2 }, { x: f.x + f.sizeFt / 2, y: f.y + f.sizeFt / 2 });
  const b = boundsOf(pts);
  if (!b) return;
  const dataW = 230;
  const box = { x: AREA.x, y: AREA.y, w: AREA.w - dataW - 16, h: AREA.h - 40 };
  const pad = 6;
  const [k, scaleLabel] = pickScale(b.width + pad * 2, b.depth + pad * 2, box.w, box.h);
  const ox = box.x + (box.w - (b.width + pad * 2) * k) / 2 + pad * k;
  const oy = box.y + (box.h - (b.depth + pad * 2) * k) / 2 + pad * k;
  const P = (p: Pt): Pt => ({ x: ox + (p.x - b.minX) * k, y: oy + (p.y - b.minY) * k });
  const closed = (q: Pt[]) => [...q, q[0]!].map(P);

  // Slabs: the house slab, porch and carport slabs, outside slabs (light fill).
  doc.setFillColor(232, 230, 225);
  doc.setDrawColor(120, 120, 120);
  lw(c, 0.6);
  if (ground && design.foundation === 'slab') {
    const fp = footprintPolygon(ground);
    if (fp) poly(c, closed(fp), 'FD');
    for (const p of ground.porches ?? []) poly(c, closed([{ x: p.x, y: p.y }, { x: p.x + p.w, y: p.y }, { x: p.x + p.w, y: p.y + p.h }, { x: p.x, y: p.y + p.h }]), 'FD');
  }
  if (settings.carports.slabMaterialUsdPerSqft > 0) for (const p of design.carports ?? []) poly(c, closed([{ x: p.x, y: p.y }, { x: p.x + p.w, y: p.y }, { x: p.x + p.w, y: p.y + p.h }, { x: p.x, y: p.y + p.h }]), 'FD');
  (cc?.slabs ?? []).forEach((sl) => {
    poly(c, closed(sl.pts), 'FD');
    const m = P({ x: sl.pts.reduce((a, q) => a + q.x, 0) / sl.pts.length, y: sl.pts.reduce((a, q) => a + q.y, 0) / sl.pts.length });
    text(c, `${sl.thicknessIn}" SLAB`, m.x, m.y + 2, 6.5, { align: 'center', bold: true });
  });
  if (ground && design.foundation === 'slab') {
    const ctr = storyBounds(ground);
    if (ctr) { const m = P({ x: ctr.minX + ctr.width / 2, y: ctr.minY + ctr.depth / 2 }); text(c, `${settings.concrete.houseSlabIn}" SLAB ON GRADE`, m.x, m.y, 7.5, { align: 'center', bold: true }); text(c, '#3 @ 12" EACH WAY', m.x, m.y + 9, 6.5, { align: 'center' }); }
  }
  doc.setDrawColor(0, 0, 0);

  // Walls above, for reference: thin lines.
  doc.setDrawColor(150, 150, 150);
  lw(c, 0.5);
  for (const w of ground?.walls ?? []) { const a = P(w.a), e = P(w.b); doc.line(a.x, a.y, e.x, e.y); }
  doc.setDrawColor(0, 0, 0);

  // Footings below ground: dashed.
  dashed(c, true, [4, 2]);
  lw(c, 0.8);
  const turndowns = cc?.turndowns ?? [];
  if (ground && !turndowns.length && design.foundation === 'slab') {
    for (const w of ground.walls.filter((x) => x.exterior)) poly(c, closed(bandPts(w.a, w.b, settings.concrete.perimeterFootingWidthIn / 12)));
  }
  for (const td of turndowns) poly(c, closed(bandPts(td.a, td.b, td.widthIn / 12)));
  (cc?.footings ?? []).forEach((f, i) => {
    const a = P({ x: f.x - f.sizeFt / 2, y: f.y - f.sizeFt / 2 });
    doc.rect(a.x, a.y, f.sizeFt * k, f.sizeFt * k);
    dashed(c, false);
    text(c, `F${i + 1}`, a.x + f.sizeFt * k + 2, a.y - 1, 6.5, { bold: true });
    dashed(c, true, [4, 2]);
  });
  const piers = design.foundation === 'raised' && ground ? pierPositions(ground) : [];
  for (const p of piers) { const a = P({ x: p.x - 1.25, y: p.y - 1.25 }); doc.rect(a.x, a.y, 2.5 * k, 2.5 * k); }
  dashed(c, false);

  // Columns and piers: solid.
  doc.setFillColor(60, 60, 60);
  for (const p of piers) { const a = P({ x: p.x - 0.5, y: p.y - 0.5 }); doc.rect(a.x, a.y, k, k, 'F'); }
  (cc?.columns ?? []).forEach((col, i) => {
    const h = col.sizeIn / 24;
    const a = P({ x: col.x - h, y: col.y - h });
    doc.rect(a.x, a.y, 2 * h * k, 2 * h * k, 'F');
    text(c, `C${i + 1}`, a.x + 2 * h * k + 2, a.y + 2 * h * k + 7, 6.5, { bold: true });
  });
  // Beams above: long dashes.
  dashed(c, true, [8, 2]);
  lw(c, 0.5);
  (cc?.beams ?? []).forEach((bm) => poly(c, closed(bandPts(bm.a, bm.b, bm.widthIn / 12))));
  dashed(c, false);

  // ── Data column ──
  const dx = AREA.x + AREA.w - dataW;
  let y = AREA.y + 10;
  const row = (l: string, r: string, bold = false) => {
    text(c, l, dx, y, 7.2, { bold });
    text(c, r, dx + dataW, y, 7.2, { align: 'right', bold });
    y += 10;
  };
  text(c, 'CONCRETE AND REBAR', dx, y, 10, { bold: true });
  y += 14;
  text(c, 'Part', dx, y, 6.5, { bold: true }); text(c, 'Concrete / rebar', dx + dataW, y, 6.5, { align: 'right', bold: true });
  y += 4; lw(c, 0.4); doc.line(dx, y, dx + dataW, y); y += 9;
  for (const p of t.parts) {
    row(p.label, p.id === 'walls' ? 'Steel frame, none' : `${p.yd3.toFixed(2)} yd³ / ${Math.round(p.rebarLb)} lb`, true);
    for (const it of p.items) {
      const lines = doc.splitTextToSize(`${it.label}: ${it.detail}`, dataW - 60) as string[];
      lines.forEach((l, i) => { text(c, l, dx + 6, y + i * 8, 6.3); });
      text(c, `${it.yd3.toFixed(2)} yd³`, dx + dataW, y, 6.3, { align: 'right' });
      y += lines.length * 8 + 2;
    }
  }
  lw(c, 0.4); doc.line(dx, y - 4, dx + dataW, y - 4); y += 4;
  row(`Total concrete (+${Math.round(settings.concrete.concreteWaste * 100)}%)`, `${t.yd3.toFixed(1)} yd³  (${t.m3.toFixed(1)} m³)`, true);
  row('Total rebar', `${Math.round(t.rebarLb)} lb  (${Math.round(t.rebarKg)} kg)`, true);
  for (const bar of t.bars) row(`  ${bar.size} bars, ${settings.concrete.rebarStockFt} ft lengths`, `${bar.lengths}`);
  y += 8;
  text(c, 'IF THE WALLS WERE CONCRETE BLOCK', dx, y, 9, { bold: true });
  y += 13;
  row(`Blocks ${settings.concrete.blockThicknessIn}"×${settings.concrete.blockHeightIn}"×${settings.concrete.blockLengthIn}"`, `${t.block.blocks.toLocaleString()}`);
  row('Cement for mortar (94 lb bags)', `${t.block.mortarBags}`);
  for (const it of t.block.items) row(`${it.label}`, `${it.yd3.toFixed(2)} yd³`);
  row('Extra rebar', `${Math.round(t.block.rebarLb)} lb`);
  y += 8;
  text(c, 'LEGEND', dx, y, 9, { bold: true });
  y += 12;
  doc.setFillColor(232, 230, 225); lw(c, 0.6); doc.rect(dx, y - 7, 26, 7, 'FD'); text(c, 'Concrete slab', dx + 34, y, 7); y += 11;
  dashed(c, true, [4, 2]); doc.rect(dx, y - 7, 26, 7); dashed(c, false); text(c, 'Footing or turndown (below ground)', dx + 34, y, 7); y += 11;
  doc.setFillColor(60, 60, 60); doc.rect(dx + 9, y - 8, 8, 8, 'F'); text(c, 'Concrete column or pier', dx + 34, y, 7); y += 11;
  dashed(c, true, [8, 2]); doc.rect(dx, y - 7, 26, 7); dashed(c, false); text(c, 'Concrete beam (above)', dx + 34, y, 7); y += 14;
  const notes = [
    'Quantities are estimates for budgeting. Footing sizes, slab thickness and reinforcement to be confirmed by a structural engineer for the site soil.',
    'Concrete 3000 psi (20 MPa) minimum at 28 days. 3 in cover to rebar in footings, 1.5 in in columns and beams.',
  ];
  for (const n of notes) {
    const lines = doc.splitTextToSize(n, dataW) as string[];
    lines.forEach((l, i) => text(c, l, dx, y + i * 8.5, 6.6));
    y += lines.length * 8.5 + 5;
  }

  viewTitle(c, 1, 'Foundation plan', scaleLabel, AREA.x, AREA.y + AREA.h - 18);
  titleBlock(c, number, 'Foundation and concrete', scaleLabel);
};

// ── Elevations ───────────────────────────────────────────────────────────
type View = 'front' | 'rear' | 'left' | 'right';
const VIEW_NAMES: Record<View, string> = { front: 'Front elevation', rear: 'Rear elevation', left: 'Left elevation', right: 'Right elevation' };
/** Horizontal coordinate as seen from each side, and the direction the viewer looks from. */
const toU = (v: View, p: { x: number; y: number }) => (v === 'front' ? p.x : v === 'rear' ? -p.x : v === 'left' ? p.y : -p.y);
const VIEW_DIR: Record<View, Pt> = { front: { x: 0, y: 1 }, rear: { x: 0, y: -1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } };

type Seg3 = [{ x: number; y: number; z: number }, { x: number; y: number; z: number }];

/** Roof outline edges (eaves, ridge, hips or rakes) in plan x/y with height z. */
const roofEdges = (b: Bounds, design: Design, topZ: number): Seg3[] => {
  const r = design.roof;
  if (r.type === 'flat') {
    const z1 = topZ + 0.5 + r.parapetFt;
    const c = [[b.minX, b.minY], [b.maxX, b.minY], [b.maxX, b.maxY], [b.minX, b.maxY]];
    return c.flatMap(([x, y], i) => {
      const [x2, y2] = c[(i + 1) % 4]!;
      return [[{ x: x!, y: y!, z: z1 }, { x: x2!, y: y2!, z: z1 }]] as Seg3[];
    });
  }
  if (r.type === 'shed') {
    const o = sideOverhangs(r);
    const { high, low, span } = monoSlope(b, r);
    const { u0, u1, end0, end1 } = monoEnds(b, r);
    const at = monoPoint(b, r, topZ);
    const ua = u0 - o[end0], ub = u1 + o[end1], va = -o[high], vb = span + o[low];
    const c = [at(ua, va), at(ub, va), at(ub, vb), at(ua, vb)];
    return c.map((p, i) => [p, c[(i + 1) % 4]!] as Seg3);
  }
  const o = r.overhangFt, s = r.pitch / 12;
  const alongX = r.ridgeAxis === 'auto' ? b.width >= b.depth : r.ridgeAxis === 'x';
  const [u0, u1, v0, v1] = alongX ? [b.minX, b.maxX, b.minY, b.maxY] : [b.minY, b.maxY, b.minX, b.maxX];
  const vm = (v0 + v1) / 2, span = v1 - v0;
  const ridge = topZ + (span / 2) * s, eave = topZ - o * s;
  const P = (u: number, v: number, z: number) => (alongX ? { x: u, y: v, z } : { x: v, y: u, z });
  const E = { a: P(u0 - o, v0 - o, eave), b: P(u1 + o, v0 - o, eave), c: P(u1 + o, v1 + o, eave), d: P(u0 - o, v1 + o, eave) };
  if (r.type === 'gable') {
    const ra = P(u0 - o, vm, ridge), rb = P(u1 + o, vm, ridge);
    return [[E.a, E.b], [E.d, E.c], [ra, rb], [E.a, ra], [E.d, ra], [E.b, rb], [E.c, rb]];
  }
  const half = span / 2;
  const ra = P(Math.min(u0 + half, (u0 + u1) / 2), vm, ridge), rb = P(Math.max(u1 - half, (u0 + u1) / 2), vm, ridge);
  return [[E.a, E.b], [E.b, E.c], [E.c, E.d], [E.d, E.a], [ra, rb], [E.a, ra], [E.d, ra], [E.b, rb], [E.c, rb]];
};

const SIDE_NAME: Record<PlanSide, string> = { front: 'front', back: 'back', left: 'left', right: 'right' };

/** One line describing the roof, for the cover sheet. */
export const roofSummary = (design: Design): string => {
  const r = design.roof;
  if (r.type === 'flat') return 'Flat with parapet';
  if (r.type !== 'shed') return `${roofTypeName(r)}, ${r.pitch}/12 pitch, ${r.overhangFt} ft overhang`;
  const o = sideOverhangs(r);
  const high = r.highSide ?? 'back';
  const same = PLAN_SIDES.every((sd) => o[sd] === o.front);
  const oh = same ? `${o.front} ft overhang` : `overhang ${PLAN_SIDES.map((sd) => `${SIDE_NAME[sd]} ${o[sd]} ft`).join(', ')}`;
  return `Mono-slope, ${r.pitch}/12 pitch, high at the ${SIDE_NAME[high]}, ${oh}`;
};

const mainRoofBounds = (story: Story): Bounds | null => {
  const b = storyBounds(story);
  if (!b) return null;
  let minX = b.minX - 0.25, minY = b.minY - 0.25, maxX = b.maxX + 0.25, maxY = b.maxY + 0.25;
  for (const p of story.porches ?? []) if (p.roof === 'main') {
    minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x + p.w); maxY = Math.max(maxY, p.y + p.h);
  }
  return { minX, minY, maxX, maxY, width: maxX - minX, depth: maxY - minY };
};

/** Everything an elevation draws, in (u, height) coordinates. */
const elevationModel = (design: Design, v: View) => {
  const stories = design.stories.filter((s) => s.walls.length);
  const Hh = design.wallHeightFt;
  const rects: { u0: number; u1: number; z0: number; z1: number; kind: 'wall' | 'base' | 'post' | 'porch'; back: boolean }[] = [];
  const openings: { u0: number; u1: number; z0: number; z1: number; kind: 'window' | 'door'; mark: string }[] = [];
  const lines: { a: Pt; b: Pt; kind: 'roof' | 'rail' | 'stair'; back: boolean }[] = [];
  const roofPolys: { pts: Pt[]; back: boolean }[] = [];
  // Things behind the house (seen from this side) are drawn first, so the house covers them.
  let back = false;
  const g0 = storyBounds(design.stories.find((s) => s.walls.length) ?? design.stories[0]!);
  const centre = g0 ? { x: g0.minX + g0.width / 2, y: g0.minY + g0.depth / 2 } : { x: 0, y: 0 };
  const halfDepth = g0 ? (Math.abs(VIEW_DIR[v].x) * g0.width + Math.abs(VIEW_DIR[v].y) * g0.depth) / 2 : 0;
  const isBehind = (pt: Pt) => (pt.x - centre.x) * VIEW_DIR[v].x + (pt.y - centre.y) * VIEW_DIR[v].y < -halfDepth + 0.5;
  const dirV = VIEW_DIR[v];
  const marks = new Map(openingMarks(design).list.map((m) => [m.o, m.mark]));
  const proj = (p: { x: number; y: number }) => toU(v, p);
  const span = (pts: { x: number; y: number }[]) => { const us = pts.map(proj); return [Math.min(...us), Math.max(...us)] as const; };

  stories.forEach((st, i) => {
    const z0 = storyElevation(design, i);
    const ext = st.walls.filter((w) => w.exterior);
    const [a, b] = span(ext.flatMap((w) => [w.a, w.b]));
    rects.push({ back, u0: a - 0.25, u1: b + 0.25, z0: i === 0 ? z0 - (design.foundation === 'raised' ? SLAB_FT : z0) : z0 - SLAB_FT, z1: z0 + Hh, kind: 'wall' });
    // Openings on walls that face the viewer.
    for (const w of ext) {
      const L = wallLength(w);
      const nx = -(w.b.y - w.a.y) / L, ny = (w.b.x - w.a.x) / L;
      // Outward normal: the side away from the building centre.
      const bb = storyBounds(st)!;
      const mid = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 };
      const toC = { x: bb.minX + bb.width / 2 - mid.x, y: bb.minY + bb.depth / 2 - mid.y };
      const sgn = nx * toC.x + ny * toC.y > 0 ? -1 : 1;
      if ((nx * sgn) * dirV.x + (ny * sgn) * dirV.y < 0.7) continue;
      for (const o of openingsOnWall(st, w.id)) {
        const cpt = pointAlong(w, o.offsetFt);
        const cu = proj(cpt);
        openings.push({ u0: cu - o.widthFt / 2, u1: cu + o.widthFt / 2, z0: z0 + o.sillFt, z1: z0 + o.sillFt + o.heightFt, kind: o.kind, mark: marks.get(o) ?? '' });
      }
    }
    // Galleries / porches.
    for (const p of st.porches ?? []) {
      back = isBehind({ x: p.x + p.w / 2, y: p.y + p.h / 2 });
      const [pa, pb] = span([{ x: p.x, y: p.y }, { x: p.x + p.w, y: p.y + p.h }]);
      const onGround = i === 0 && design.foundation === 'slab';
      rects.push({ back, u0: pa, u1: pb, z0: onGround ? 0 : z0 - SLAB_FT, z1: z0, kind: 'porch' });
      const sides = porchSides(p, st);
      const cols = columnPositions(sides, p, 10);
      const roofed = p.roof !== 'none';
      const colTop = p.roof === 'main' || p.roof === 'gable' ? z0 + Hh : roofed ? z0 + Math.min(Hh, 8.5) : z0 + 3.25;
      for (const cp of cols) {
        const cu = proj(cp);
        if (!onGround) rects.push({ back, u0: cu - 0.375, u1: cu + 0.375, z0: 0, z1: z0 - SLAB_FT, kind: 'post' });
        if (roofed) rects.push({ back, u0: cu - 0.3, u1: cu + 0.3, z0, z1: colTop, kind: 'post' });
      }
      if (p.railing) {
        lines.push({ back, a: { x: pa, y: z0 + 3.25 }, b: { x: pb, y: z0 + 3.25 }, kind: 'rail' });
        lines.push({ back, a: { x: pa, y: z0 + 0.3 }, b: { x: pb, y: z0 + 0.3 }, kind: 'rail' });
      }
      if (p.roof === 'gable') {
        const pr = { minX: p.x, minY: p.y, maxX: p.x + p.w, maxY: p.y + p.h, width: p.w, depth: p.h };
        const wallSide = (Object.entries(sides).find(([, s]) => s === 'wall')?.[0]) ?? 'top';
        const ridgeAxis = wallSide === 'top' || wallSide === 'bottom' ? 'y' : 'x';
        const segs = roofEdges(pr, { ...design, roof: { ...design.roof, type: 'gable', overhangFt: 0.75, ridgeAxis, pitch: Math.min(design.roof.pitch || 4, 6) } }, z0 + Hh);
        for (const [a3, b3] of segs) lines.push({ back, a: { x: proj(a3), y: a3.z }, b: { x: proj(b3), y: b3.z }, kind: 'roof' });
        roofPolys.push({ back, pts: hull(segs.flatMap(([a3, b3]) => [{ x: proj(a3), y: a3.z }, { x: proj(b3), y: b3.z }])) });
      } else if (p.roof === 'flat' || p.roof === 'lean-to') {
        rects.push({ back, u0: pa - 0.5, u1: pb + 0.5, z0: colTop, z1: colTop + 0.5, kind: 'base' });
      }
    }
    back = false;
    // Piers under a raised ground floor.
    if (i === 0 && design.foundation === 'raised') {
      const bb = storyBounds(st)!;
      const nx = Math.max(2, Math.round(bb.width / 8) + 1), ny = Math.max(2, Math.round(bb.depth / 8) + 1);
      const us = new Set<number>();
      for (let ix = 0; ix < nx; ix++) for (let iy = 0; iy < ny; iy++) us.add(Math.round(proj({ x: bb.minX + (bb.width * ix) / (nx - 1), y: bb.minY + (bb.depth * iy) / (ny - 1) }) * 10) / 10);
      for (const u of us) rects.push({ back, u0: u - 0.4, u1: u + 0.4, z0: 0, z1: RAISED_FT - SLAB_FT, kind: 'post' });
    }
    // Columns under an overhanging upper floor.
    if (i > 0) {
      for (const r of exposedRects(st, stories[i - 1]!)) for (const cp of columnPositions(r.sides, r, 10)) {
        const cu = proj(cp);
        rects.push({ back, u0: cu - 0.375, u1: cu + 0.375, z0: 0, z1: z0 - SLAB_FT, kind: 'post' });
      }
    }
  });
  back = false;
  // Main roof.
  const top = stories[stories.length - 1];
  const topZ = storyElevation(design, stories.length - 1) + Hh;
  let ridgeZ = topZ;
  if (top) {
    const b = mainRoofBounds(top);
    if (b) {
      const segs = roofEdges(b, design, topZ);
      for (const [a3, b3] of segs) {
        lines.push({ back, a: { x: proj(a3), y: a3.z }, b: { x: proj(b3), y: b3.z }, kind: 'roof' });
        ridgeZ = Math.max(ridgeZ, a3.z, b3.z);
      }
      if (design.roof.type === 'flat') rects.push({ back, u0: proj({ x: b.minX, y: b.minY }), u1: proj({ x: b.maxX, y: b.maxY }), z0: topZ, z1: topZ + 0.5 + design.roof.parapetFt, kind: 'wall' });
      else roofPolys.push({ back, pts: hull(segs.flatMap(([a3, b3]) => [{ x: proj(a3), y: a3.z }, { x: proj(b3), y: b3.z }])) });
    }
  }
  // Outside stairs.
  for (const s of design.stairs ?? []) {
    if (!(s.from < 0 || s.fromGround)) continue;
    const g = stairGeometry(design, s);
    back = isBehind({ x: g.rect.x + g.rect.w / 2, y: g.rect.y + g.rect.h / 2 });
    for (const f of g.flights) {
      const a = proj(f.start), b = proj({ x: f.start.x + f.dir.x * f.run, y: f.start.y + f.dir.y * f.run });
      const zTop = f.topLevel, zBot = f.topLevel - f.risers * g.rise;
      if (Math.abs(a - b) < 0.5) {
        const hw = f.width / 2;
        rects.push({ back, u0: a - hw, u1: a + hw, z0: zBot, z1: zTop, kind: 'base' });
      } else {
        lines.push({ back, a: { x: a, y: zTop }, b: { x: b, y: zBot }, kind: 'stair' });
        lines.push({ back, a: { x: a, y: zTop + 3 }, b: { x: b, y: zBot + 3 }, kind: 'rail' });
      }
    }
  }
  // Carports.
  for (const cp of design.carports ?? []) {
    const [a, b] = span([{ x: cp.x, y: cp.y }, { x: cp.x + cp.w, y: cp.y + cp.h }]);
    back = isBehind({ x: cp.x + cp.w / 2, y: cp.y + cp.h / 2 });
    rects.push({ back, u0: a - 0.5, u1: b + 0.5, z0: 8.5, z1: 9, kind: 'base' });
    for (const cpt of columnPositions({ top: 'edge', bottom: 'edge', left: 'edge', right: 'edge' }, cp, 12)) {
      const u = proj(cpt);
      rects.push({ back, u0: u - 0.2, u1: u + 0.2, z0: 0, z1: 8.5, kind: 'post' });
    }
  }
  const allU = [...rects.flatMap((r) => [r.u0, r.u1]), ...lines.flatMap((l) => [l.a.x, l.b.x])];
  return { rects, openings, lines, roofPolys, uMin: Math.min(...allU), uMax: Math.max(...allU), ridgeZ, topZ, stories };
};

/** Convex hull (for shading roof planes in elevation). */
function hull(pts: Pt[]): Pt[] {
  const p = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const cross = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower: Pt[] = [], upper: Pt[] = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2]!, lower[lower.length - 1]!, q) <= 0) lower.pop(); lower.push(q); }
  for (const q of [...p].reverse()) { while (upper.length >= 2 && cross(upper[upper.length - 2]!, upper[upper.length - 1]!, q) <= 0) upper.pop(); upper.push(q); }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

const drawElevation = (c: Ctx, v: View, box: { x: number; y: number; w: number; h: number }, n: number) => {
  const { doc, design } = c;
  const m = elevationModel(design, v);
  const wFt = m.uMax - m.uMin + 16, hFt = m.ridgeZ + 6;
  const [k, scaleLabel] = pickScale(wFt, hFt, box.w - 90, box.h - 40);
  const ox = box.x + 20 + 8 * k - m.uMin * k;
  const groundY = box.y + box.h - 34;
  const X = (u: number) => ox + u * k, Y = (z: number) => groundY - z * k;

  // Ground line.
  lw(c, 1.4);
  doc.line(X(m.uMin - 6), groundY, X(m.uMax + 6), groundY);
  // Draw what is behind the house first, then the house, then what is in front.
  const layer = (isBack: boolean) => {
    doc.setFillColor(255, 255, 255);
    for (const kind of ['porch', 'wall', 'base', 'post'] as const) {
      lw(c, kind === 'wall' ? 0.9 : 0.6);
      for (const r of m.rects.filter((q) => q.kind === kind && q.back === isBack)) {
        if (r.z1 - r.z0 <= 0.01) continue;
        doc.rect(X(r.u0), Y(r.z1), (r.u1 - r.u0) * k, (r.z1 - r.z0) * k, 'FD');
      }
    }
    doc.setFillColor(228, 228, 228);
    lw(c, 0.8);
    for (const ph of m.roofPolys.filter((q) => q.back === isBack)) poly(c, ph.pts.map((p) => ({ x: X(p.x), y: Y(p.y) })), 'FD');
    for (const l of m.lines.filter((q) => q.back === isBack)) {
      lw(c, l.kind === 'roof' ? 0.7 : 0.5);
      doc.line(X(l.a.x), Y(l.a.y), X(l.b.x), Y(l.b.y));
    }
  };
  layer(true);
  layer(false);
  // Windows and doors.
  for (const o of m.openings) {
    const x0 = X(o.u0), y1 = Y(o.z1), w = (o.u1 - o.u0) * k, h = (o.z1 - o.z0) * k;
    { const g = o.kind === 'window' ? 238 : 255; doc.setFillColor(g, g, g); }
    lw(c, 0.6);
    doc.rect(x0, y1, w, h, 'FD');
    lw(c, 0.3);
    if (o.kind === 'window') { doc.line(x0 + w / 2, y1, x0 + w / 2, y1 + h); doc.rect(x0 + 1.5, y1 + 1.5, w - 3, h - 3); }
    else { doc.rect(x0 + w * 0.15, y1 + h * 0.08, w * 0.7, h * 0.35); doc.rect(x0 + w * 0.15, y1 + h * 0.52, w * 0.7, h * 0.38); }
    if (o.mark) text(c, o.mark, x0 + w / 2, y1 - 3, 5, { align: 'center' });
  }
  // Level markers on the right.
  const levels: [string, number][] = [['GRADE', 0]];
  m.stories.forEach((_, i) => levels.push([i === 0 ? 'FIN. FLOOR' : `FLOOR ${i + 1}`, storyElevation(design, i)]));
  levels.push(['WALL PLATE', m.topZ]);
  if (design.roof.type !== 'flat') levels.push([design.roof.type === 'shed' ? 'ROOF HIGH POINT' : 'RIDGE', m.ridgeZ]);
  const lx = X(m.uMax + 3);
  for (const [label, z] of levels) {
    dashed(c, true, [6, 3]);
    lw(c, 0.3);
    doc.setDrawColor(120, 120, 120);
    doc.line(X(m.uMin - 3), Y(z), lx, Y(z));
    doc.setDrawColor(0, 0, 0);
    dashed(c, false);
    doc.circle(lx + 5, Y(z), 4, 'S');
    doc.setFillColor(0, 0, 0);
    doc.lines([[0, -4], [4, 4]], lx + 5, Y(z), [1, 1], 'F', true);
    text(c, label, lx + 12, Y(z) - 1, 6.5, { bold: true });
    text(c, ftIn(z), lx + 12, Y(z) + 7, 6.5);
  }
  viewTitle(c, n, VIEW_NAMES[v], scaleLabel, box.x + 10, box.y + box.h - 10);
  return scaleLabel;
};

const elevationSheet = (c: Ctx, views: [View, View], number: string, startN: number) => {
  const half = AREA.h / 2;
  const s1 = drawElevation(c, views[0], { x: AREA.x, y: AREA.y, w: AREA.w, h: half }, startN);
  const s2 = drawElevation(c, views[1], { x: AREA.x, y: AREA.y + half, w: AREA.w, h: half }, startN + 1);
  titleBlock(c, number, 'Elevations', s1 === s2 ? s1 : 'As noted');
};

// ── Schedules and roof plan ──────────────────────────────────────────────
const table = (c: Ctx, x: number, y: number, title: string, cols: { h: string; w: number }[], rows: string[][]) => {
  const { doc } = c;
  const rowH = 13;
  const total = cols.reduce((a, q) => a + q.w, 0);
  text(c, title.toUpperCase(), x, y, 9, { bold: true });
  y += 6;
  lw(c, 0.6);
  doc.setFillColor(235, 235, 235);
  doc.rect(x, y, total, rowH, 'FD');
  let cx = x;
  for (const col of cols) { text(c, col.h, cx + 3, y + 9, 6.5, { bold: true }); cx += col.w; }
  lw(c, 0.3);
  rows.forEach((r, i) => {
    const ry = y + rowH * (i + 1);
    doc.rect(x, ry, total, rowH);
    let ccx = x;
    r.forEach((cell, j) => {
      const s = doc.splitTextToSize(cell, cols[j]!.w - 5)[0] as string;
      text(c, s, ccx + 3, ry + 9, 6.5);
      ccx += cols[j]!.w;
    });
  });
  return y + rowH * (rows.length + 1) + 16;
};

const STYLE_NAMES: Record<string, string> = { sliding: 'Sliding', casement: 'Casement', jalousie: 'Jalousie (louvre)', demerara: 'Demerara (louvred hood)', fixed: 'Fixed', single: 'Single swing', double: 'Double swing', };

const schedulesSheet = (c: Ctx, number: string) => {
  const { design, settings } = c;
  const { windows, doors } = openingMarks(design);
  let y = AREA.y + 10;
  const x = AREA.x;
  y = table(c, x, y, 'Window schedule', [{ h: 'Mark', w: 38 }, { h: 'Type', w: 110 }, { h: 'Width', w: 46 }, { h: 'Height', w: 46 }, { h: 'Sill', w: 42 }, { h: 'Qty', w: 30 }],
    [...windows.values()].map((g) => { const o = g[0]!.o; return [g[0]!.mark, STYLE_NAMES[o.style ?? 'sliding'] ?? '', ftIn(o.widthFt), ftIn(o.heightFt), ftIn(o.sillFt), String(g.length)]; }));
  y = table(c, x, y, 'Door schedule', [{ h: 'Mark', w: 38 }, { h: 'Type', w: 110 }, { h: 'Width', w: 46 }, { h: 'Height', w: 46 }, { h: 'Location', w: 42 }, { h: 'Qty', w: 30 }],
    [...doors.values()].map((g) => { const o = g[0]!.o; return [g[0]!.mark, o.style === 'sliding' ? 'Glass sliding' : STYLE_NAMES[o.style ?? 'single'] ?? '', ftIn(o.widthFt), ftIn(o.heightFt), g[0]!.wall.exterior ? 'Exterior' : 'Interior', String(g.length)]; }));
  const rooms = design.stories.flatMap((st, si) => st.rooms.map((r) => [r.name, design.stories.length > 1 ? String(si + 1) : '1', `${Math.round(roomArea(r))}`, roomItem(settings, design, r, 'flooring')?.name ?? '', roomItem(settings, design, r, 'wallFinish')?.name ?? '', roomItem(settings, design, r, 'ceiling')?.name ?? '']));
  table(c, x + 330, AREA.y + 10, 'Room finish schedule', [{ h: 'Room', w: 90 }, { h: 'Floor', w: 30 }, { h: 'Sq ft', w: 36 }, { h: 'Floor finish', w: 120 }, { h: 'Walls', w: 130 }, { h: 'Ceiling', w: 110 }], rooms);

  // Roof plan in the lower right.
  const top = design.stories.filter((s) => s.walls.length).at(-1);
  const b = top && mainRoofBounds(top);
  if (b) {
    const box = { x: x + 330, y: Math.max(y, AREA.y + 60 + rooms.length * 13 + 40), w: AREA.w - 330, h: 0 };
    box.h = AREA.y + AREA.h - box.y - 10;
    const o = Math.max(...Object.values(sideOverhangs(design.roof)));
    const [k, scaleLabel] = pickScale(b.width + 2 * o + 10, b.depth + 2 * o + 10, box.w, box.h - 40);
    const ox = box.x + (box.w - (b.width + 2 * o) * k) / 2 + o * k;
    const oy = box.y + 10 + o * k;
    const P = (p: { x: number; y: number }) => ({ x: ox + (p.x - b.minX) * k, y: oy + (p.y - b.minY) * k });
    lw(c, 0.7);
    for (const [a3, b3] of roofEdges(b, design, 0)) { const a = P(a3), bb = P(b3); c.doc.line(a.x, a.y, bb.x, bb.y); }
    dashed(c, true);
    lw(c, 0.4);
    const wb = storyBounds(top)!;
    const a = P({ x: wb.minX, y: wb.minY });
    c.doc.rect(a.x, a.y, wb.width * k, wb.depth * k);
    dashed(c, false);
    const roofName = roofingItem(settings, design)?.name ?? '';
    if (design.roof.type === 'shed') {
      // Arrow down the slope, from the high side to the low side.
      const { high } = monoSlope(b, design.roof);
      const mid = P({ x: b.minX + b.width / 2, y: b.minY + b.depth / 2 });
      const d = { back: [0, 1], front: [0, -1], left: [1, 0], right: [-1, 0] }[high] as [number, number];
      const len = Math.min(b.width, b.depth) * k * 0.3;
      const tip = { x: mid.x + d[0] * len / 2, y: mid.y + d[1] * len / 2 };
      lw(c, 0.6);
      c.doc.line(mid.x - d[0] * len / 2, mid.y - d[1] * len / 2, tip.x, tip.y);
      c.doc.line(tip.x, tip.y, tip.x - d[0] * 5 + d[1] * 3, tip.y - d[1] * 5 + d[0] * 3);
      c.doc.line(tip.x, tip.y, tip.x - d[0] * 5 - d[1] * 3, tip.y - d[1] * 5 - d[0] * 3);
      text(c, 'DOWN', tip.x + d[0] * 4 + 2, tip.y + d[1] * 4 + 8, 6);
    }
    text(c, design.roof.type === 'flat' ? `Flat roof, ${roofName}` : `${roofTypeName(design.roof)} roof ${design.roof.pitch}/12, ${roofName}`, ox, oy + (b.depth + o) * k + 14, 7);
    viewTitle(c, 1, 'Roof plan', scaleLabel, box.x, AREA.y + AREA.h - 18);
  }
  titleBlock(c, number, 'Schedules and roof plan', 'As noted');
};

// ── Cover sheet ──────────────────────────────────────────────────────────
const coverSheet = (c: Ctx, image: string | null) => {
  const { doc, design, settings, estimate: e } = c;
  text(c, (design.name || 'House design').toUpperCase(), AREA.x, AREA.y + 24, 24, { bold: true });
  text(c, 'Preliminary design drawings · light-gauge steel frame', AREA.x, AREA.y + 42, 11);
  if (image) {
    try {
      const iw = AREA.w * 0.58, ih = iw / COVER_ASPECT;
      doc.addImage(image, 'JPEG', AREA.x, AREA.y + 60, iw, ih);
      lw(c, 0.5);
      doc.rect(AREA.x, AREA.y + 60, iw, ih);
    } catch { /* unsupported image: skip */ }
  }
  const rx = AREA.x + AREA.w * 0.62;
  let y = AREA.y + 70;
  const stories = design.stories.filter((s) => s.walls.length).length;
  const data: [string, string][] = [
    ['Floor area', `${Math.round(e.stats.floorAreaSqft).toLocaleString()} sq ft`],
    ['Storeys', `${stories}${design.foundation === 'raised' ? ', raised on columns' : ', on a concrete slab'}`],
    ['Lot', ((st) => `${sqft(st.lotSqft)} · site coverage ${(st.coverage * 100).toFixed(1)}%${isAutoSite(design) ? ' (placeholder boundary)' : ''}`)(siteStats(design))],
    ['Bedrooms / bathrooms', `${design.stories.flatMap((s) => s.rooms).filter((r) => r.type === 'bedroom').length} / ${design.stories.flatMap((s) => s.rooms).filter((r) => r.type === 'bathroom').length}`],
    ['Roof', roofSummary(design)],
    ['Wall framing', e.stats.studRule ?? ''],
    ['Outside walls', sidingItem(settings, design)?.name ?? ''],
    ['Roofing', roofingItem(settings, design)?.name ?? ''],
    ['Finish level', settings.trimTiers[design.specs?.trim ?? 'comfortable']?.label ?? ''],
    ['Floors', slotItem(settings, design, 'flooring')?.name ?? ''],
  ];
  if (e.status === 'ok') data.push(['Estimated cost', `${formatGyd(e.totalUsd, settings.currency.gydPerUsd)} (estimate, subject to contractor)`]);
  text(c, 'PROJECT DATA', rx, y, 10, { bold: true });
  y += 14;
  for (const [k2, val] of data) {
    text(c, k2, rx, y, 7.5, { bold: true });
    const lines = doc.splitTextToSize(val, AREA.x + AREA.w - rx - 100) as string[];
    lines.forEach((l, i) => text(c, l, rx + 100, y + i * 9, 7.5));
    y += 9 * Math.max(1, lines.length) + 4;
  }
  y += 10;
  text(c, 'SHEET INDEX', rx, y, 10, { bold: true });
  y += 14;
  for (const s of c.sheets) { text(c, s.number, rx, y, 8, { bold: true }); text(c, s.title, rx + 50, y, 8); y += 12; }
  // General notes along the bottom.
  const notes = [
    'All dimensions in feet and inches. Plan dimensions are to the centre of walls. Verify all dimensions on site before construction.',
    `Walls: cold-formed (light-gauge) steel studs at ${settings.framing.studSpacingIn}" on centre with top and bottom track; box headers and cripples at every opening.`,
    'Structural design, connections and roof tie-downs to be certified by a qualified engineer. Foundations to suit site soil conditions.',
    'Floor, roof and gallery framing: steel joists for spans up to 15 ft, steel trusses for longer spans, per engineer.',
    'Finishes as listed in the room finish schedule. Window and door sizes are rough openings.',
    'These drawings are preliminary and are not for construction. All prices are estimates, subject to contractor.',
  ];
  let ny = AREA.y + AREA.h - 12 - notes.length * 11;
  text(c, 'GENERAL NOTES', AREA.x, ny - 6, 10, { bold: true });
  notes.forEach((nt, i) => { text(c, `${i + 1}. ${nt}`, AREA.x, ny + 6 + i * 11, 7.5); });
  titleBlock(c, 'A-000', 'Cover sheet', 'NTS');
  ny = 0;
};

// ── Entry point ──────────────────────────────────────────────────────────
export const buildDrawingSet = (design: Design, settings: Settings, estimate: Estimate, image: string | null): jsPDF => {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: [W, H] });
  const used = design.stories.map((s, i) => ({ s, i })).filter(({ s }) => s.walls.length);
  const sheets = [
    { number: 'A-000', title: 'Cover sheet, project data, notes' },
    { number: 'A-100', title: 'Site plan' },
    ...used.map(({ i }, j) => ({ number: `A-${101 + j}`, title: i === 0 ? 'Ground floor plan' : i === 1 ? 'First floor plan' : `Floor ${i + 1} plan` })),
    { number: 'A-201', title: 'Front and rear elevations' },
    { number: 'A-202', title: 'Left and right elevations' },
    { number: 'A-301', title: 'Schedules and roof plan' },
    { number: 'S-101', title: 'Foundation plan, concrete and rebar' },
  ];
  const c: Ctx = { doc, design, settings, estimate, date: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }), sheets };
  doc.setProperties({ title: `${design.name} drawings`, creator: 'House Designer, guyanaframe.com' });
  coverSheet(c, image);
  doc.addPage();
  siteSheet(c, 'A-100');
  const marks = new Map(openingMarks(design).list.map((m) => [m.o, m.mark]));
  used.forEach(({ i }, j) => { doc.addPage(); floorPlanSheet(c, i, `A-${101 + j}`, marks); });
  doc.addPage();
  elevationSheet(c, ['front', 'rear'], 'A-201', 1);
  doc.addPage();
  elevationSheet(c, ['left', 'right'], 'A-202', 1);
  doc.addPage();
  schedulesSheet(c, 'A-301');
  doc.addPage();
  foundationSheet(c, 'S-101');
  return doc;
};

/** Cover picture shape (width / height), matching the frame on the cover sheet. */
export const COVER_ASPECT = 1 / 0.62;

/**
 * Grab the 3D view, if it is on screen, for the cover sheet. The middle of
 * the view is cropped to the cover frame's shape, so a tall phone view or a
 * wide desktop one is never stretched.
 */
export const snapshot3d = (): string | null => {
  const canvas = document.querySelector<HTMLCanvasElement>('.view3d canvas');
  if (!canvas || !canvas.width || !canvas.height) return null;
  try {
    let w = canvas.width, h = canvas.height;
    if (w / h > COVER_ASPECT) w = Math.round(h * COVER_ASPECT);
    else h = Math.round(w / COVER_ASPECT);
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const g = out.getContext('2d');
    if (!g) return null;
    g.drawImage(canvas, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h, 0, 0, w, h);
    return out.toDataURL('image/jpeg', 0.85);
  } catch {
    return null;
  }
};
