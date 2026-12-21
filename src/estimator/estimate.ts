// Turns a design + settings into a priced estimate, in USD (Decimal).
// The app converts to GYD for display.
import Decimal from 'decimal.js';
import { DEFAULT_COVER } from '../model/factory';
import { isOutsideStair, stairGeometry } from '../model/levels';
import {
  columnCount,
  edgeLength,
  exposedRects,
  footprintPolygon,
  pointInPolygon,
  porchSides,
  exteriorPerimeter,
  footprintArea,
  shedDepth,
  shedHighSide,
  openingsOnWall,
  spanOf,
  storyBounds,
  wallHeightOf,
  wallLength,
} from '../model/geometry';
import { monoSlope, roofTypeName, sideOverhangs } from '../model/roof';
import type { Design, PlanSide, Story } from '../model/types';
import { type Money, ZERO, sum, usd } from './money';
import { buyFor } from './catalog';
import { isOpenDoorway } from '../model/door-styles';
import { concreteTakeoff, drawnConcreteCost } from './concrete';
import type { Settings } from './settings';
import { roofingItem, trimOf } from './specs';
import { type BuyInfo, surfaceLines } from './surfaces';
import { steelPricePerLft } from './steel';
import {
  type PartTotal,
  type Piece,
  aggregateParts,
  floorFramingFor,
  roofRise,
  roofSpan,
  roofWallTakeoff,
  selectStudRule,
  storyTakeoff,
} from './takeoff';

export interface EstimateLine {
  id: string;
  label: string;
  qty: number;
  unit: string;
  materialUsd: Money;
  laborUsd: Money;
  /** Plain-language explanation of how the line was worked out. */
  explain: string;
  /** For the materials list: what to buy (price-database lines). */
  buy?: BuyInfo;
}

export type SectionId = 'framing' | 'foundation' | 'other';

export interface EstimateSection {
  id: SectionId;
  title: string;
  lines: EstimateLine[];
  materialUsd: Money;
  laborUsd: Money;
  totalUsd: Money;
}

export interface PricedPart extends PartTotal {
  pricePerLftUsd: Money;
  totalUsd: Money;
  weightLb: number;
}

export interface Estimate {
  status: 'ok' | 'engineering-required' | 'empty';
  messages: string[];
  sections: EstimateSection[];
  parts: PricedPart[];
  pieces: Piece[];
  stats: {
    stories: number;
    floorAreaSqft: number;
    footprintSqft: number;
    buildingWidthFt: number;
    studRule: string | null;
    steelWeightLb: number;
  };
  materialUsd: Money;
  laborUsd: Money;
  totalUsd: Money;
  /** The same house built with concrete block walls and concrete floors. */
  concreteBlock: { totalUsd: Money; explain: string[] } | null;
}

const r1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Parts of the job a client can leave out (advanced mode), e.g. when they
 * already have a septic system or will hire their own electrician.
 */
export type ScopeId =
  | 'foundation' | 'windows-doors' | 'floors' | 'inside-walls' | 'ceilings' | 'insulation' | 'inside-doors'
  | 'kitchen' | 'bathrooms' | 'electrical' | 'plumbing' | 'water' | 'septic' | 'overhead';

export const SCOPE_ITEMS: { id: ScopeId; label: string; included: string }[] = [
  { id: 'foundation', label: 'Foundation and slab', included: 'Concrete slab or piers and footings' },
  { id: 'windows-doors', label: 'Windows and outside doors', included: 'Windows and outside doors, installed' },
  { id: 'floors', label: 'Floor finishes', included: 'Floor tile or plank in every room' },
  { id: 'inside-walls', label: 'Inside wall finishes', included: 'Inside wall boards, tile in wet areas, paint' },
  { id: 'ceilings', label: 'Ceilings', included: 'Ceilings throughout' },
  { id: 'insulation', label: 'Insulation', included: 'Insulation in outside walls and the ceiling' },
  { id: 'inside-doors', label: 'Inside doors', included: 'Inside doors with hardware' },
  { id: 'kitchen', label: 'Kitchen', included: 'Kitchen cupboards, countertop and sink' },
  { id: 'bathrooms', label: 'Bathroom fixtures', included: 'Toilet, basin and shower in each bathroom' },
  { id: 'electrical', label: 'Electrical', included: 'Wiring, panel, outlets and lights' },
  { id: 'plumbing', label: 'Plumbing', included: 'Water supply and drain piping' },
  { id: 'water', label: 'Water tank and pump', included: 'Water tank and pump' },
  { id: 'septic', label: 'Septic tank and soakaway', included: 'Septic tank and soakaway' },
  { id: 'overhead', label: 'Builder overhead and profit', included: 'Builder supervision and profit' },
];

/** Which leave-out-able part of the job a line belongs to (none = always included). */
export const scopeOf = (sectionId: SectionId, lineId: string): ScopeId | null => {
  if (sectionId === 'foundation') return 'foundation';
  if (sectionId !== 'other') return null;
  if (lineId === 'windows' || lineId === 'ext-doors') return 'windows-doors';
  const prefix: [string, ScopeId][] = [
    ['floor-', 'floors'], ['walls-', 'inside-walls'], ['ceiling-', 'ceilings'], ['insulation-', 'insulation'],
    ['int-doors-', 'inside-doors'], ['kitchen-', 'kitchen'], ['bath-', 'bathrooms'],
  ];
  for (const [p, id] of prefix) if (lineId.startsWith(p)) return id;
  if (['electrical', 'plumbing', 'water', 'septic', 'overhead'].includes(lineId)) return lineId as ScopeId;
  return null;
};

const section = (id: SectionId, title: string, lines: EstimateLine[]): EstimateSection => {
  const materialUsd = sum(lines.map((l) => l.materialUsd));
  const laborUsd = sum(lines.map((l) => l.laborUsd));
  return { id, title, lines, materialUsd, laborUsd, totalUsd: materialUsd.plus(laborUsd) };
};

const perUnit = (qty: number, mat: number, lab: number) => ({
  materialUsd: usd(mat).mul(qty),
  laborUsd: usd(lab).mul(qty),
});

/** Rate for framing a floor or flat roof of a given span. */
export const floorSystemRate = (settings: Settings, span: number) => {
  const fr = settings.floorsAndRoofs;
  if (span <= fr.joistMaxSpanFt) {
    return { kind: 'joists' as const, rate: fr.joistRateUsdPerSqft, laborPct: fr.joistLaborPct };
  }
  return { kind: 'trusses' as const, rate: trussRate(settings, span), laborPct: fr.trussInstallLaborPct };
};

/** Truss rate for a span. Spans exactly on a tier limit take the lower rate. */
export const trussRate = (settings: Settings, span: number): number => {
  const tiers = settings.floorsAndRoofs.trussTiers;
  const hit = tiers.find((t) => t.maxSpanFt == null || span <= t.maxSpanFt);
  return (hit ?? tiers[tiers.length - 1])?.rateUsdPerSqft ?? 0;
};

const fmtFt = (n: number) => `${r1(n)} ft`;

/** A roofing line priced from the price database. */
const roofingLine = (settings: Settings, design: Design, id: string, label: string, area: number, explain: string): EstimateLine | null => {
  const item = roofingItem(settings, design);
  if (!item || area <= 0) return null;
  const b = buyFor(item, area);
  return {
    id, label: `${label}: ${item.name}`, qty: r1(area), unit: 'sq ft',
    materialUsd: usd(b.material), laborUsd: usd(b.labor), explain,
    buy: { item: item.name, qty: b.qty, unit: item.unit, unitPriceUsd: usd(item.materialUsd) },
  };
};

/**
 * Plan area of a roof including its overhang on every side. With the same
 * overhang all round this is area + perimeter × o + 4o²; each side's
 * overhang is weighted by that side's share of the outline.
 */
const roofPlanArea = (story: Story, o: Record<PlanSide, number>) => {
  const b = storyBounds(story);
  if (!b) return 0;
  const k = exteriorPerimeter(story) / (2 * (b.width + b.depth) || 1);
  const fb = o.front + o.back, lr = o.left + o.right;
  return footprintArea(story) + k * (b.width * fb + b.depth * lr) + fb * lr;
};

/** Length of a mono-slope's high wall over the top floor, feet. */
const monoSlopeLength = (d: Design, story: Story) => {
  const b = storyBounds(story);
  return b ? monoSlope(b, d.roof).length : 0;
};

export const estimate = (settings: Settings, design: Design): Estimate => {
  const stories = design.stories.filter((s) => s.walls.length > 0);
  const empty: Estimate = {
    status: 'empty',
    messages: [],
    sections: [],
    parts: [],
    pieces: [],
    stats: { stories: 0, floorAreaSqft: 0, footprintSqft: 0, buildingWidthFt: 0, studRule: null, steelWeightLb: 0 },
    materialUsd: ZERO,
    laborUsd: ZERO,
    totalUsd: ZERO,
    concreteBlock: null,
  };
  if (stories.length === 0) return { ...empty, messages: ['Draw some walls to see an estimate.'] };
  const d: Design = { ...design, stories };
  const f = settings.framing;

  const floorAreaSqft = stories.reduce((s, st) => s + footprintArea(st), 0);
  const ground = stories[0]!;
  const top = stories[stories.length - 1]!;
  const stats = {
    stories: stories.length,
    floorAreaSqft,
    footprintSqft: footprintArea(ground),
    buildingWidthFt: Math.max(...stories.map(spanOf)),
    studRule: null as string | null,
    steelWeightLb: 0,
  };

  const engineering = (msg: string): Estimate => ({
    ...empty,
    status: 'engineering-required',
    messages: [msg, 'Contact Frames and Supplies (Guyana) for an engineered design and quote.'],
    stats,
  });
  if (stories.length > f.maxStoriesPriced) {
    return engineering(`Buildings over ${f.maxStoriesPriced} stories depend on engineering, so no price is given.`);
  }
  if (d.wallHeightFt > f.maxWallHeightFt) {
    return engineering(`Walls taller than ${f.maxWallHeightFt} ft need engineering, so no price is given.`);
  }
  const rule = selectStudRule(settings, d);
  if (!rule) {
    return engineering(`No framing rule covers a ${stories.length}-story building this size.`);
  }
  stats.studRule = rule.name;

  // ── FRAMING ────────────────────────────────────────────────────────────
  const framingLines: EstimateLine[] = [];
  const pieces: Piece[] = [];
  const waste = 1 + f.wastePct;
  const priceOfPieces = (ps: Piece[]): Money =>
    sum(ps.map((p) => steelPricePerLft(settings, p.code).pricePerLft.mul(p.pieces * p.lengthFt * waste)));

  stories.forEach((story, i) => {
    const framing = floorFramingFor(rule, i);
    const ps = storyTakeoff(settings, d, story, i, framing);
    pieces.push(...ps);
    const material = priceOfPieces(ps);
    const lft = ps.reduce((s, p) => s + p.pieces * p.lengthFt, 0) * waste;
    framingLines.push({
      id: `walls-${i}`,
      label: `Wall framing, floor ${i + 1}`,
      qty: r1(lft),
      unit: 'lft steel',
      materialUsd: material,
      laborUsd: material.mul(f.laborPctOfMaterial),
      explain:
        `${framing.stud} studs${framing.backToBack ? ' back-to-back' : ''} at ${f.studSpacingIn}" OC with ${framing.track} track. ` +
        `Openings get ${f.openingStudsPerSideByStories[Math.min(stories.length, f.openingStudsPerSideByStories.length) - 1]} studs each side, a box header and cripples. ` +
        `Includes ${Math.round(f.wastePct * 100)}% waste. Labor is ${Math.round(f.laborPctOfMaterial * 100)}% of material.`,
    });
  });

  const roofWalls = roofWallTakeoff(settings, d, floorFramingFor(rule, stories.length - 1));
  if (roofWalls.length) {
    pieces.push(...roofWalls);
    const material = priceOfPieces(roofWalls);
    const lft = roofWalls.reduce((s, p) => s + p.pieces * p.lengthFt, 0) * waste;
    framingLines.push({
      id: 'roof-walls',
      label: d.roof.type === 'gable' ? 'Gable end framing' : d.roof.type === 'shed' ? 'High wall and end framing' : 'Parapet framing',
      qty: r1(lft),
      unit: 'lft steel',
      materialUsd: material,
      laborUsd: material.mul(f.laborPctOfMaterial),
      explain: 'Framed with the top floor studs and track.',
    });
  }

  // Floors: every upper floor, plus the ground floor when the house is raised.
  stories.forEach((story, i) => {
    if (i === 0 && d.foundation !== 'raised') return;
    const area = footprintArea(story);
    const span = spanOf(story);
    const sys = floorSystemRate(settings, span);
    const material = usd(sys.rate).mul(area);
    framingLines.push({
      id: `floor-${i}`,
      label: `Floor framing, floor ${i + 1}`,
      qty: r1(area),
      unit: 'sq ft',
      materialUsd: material,
      laborUsd: material.mul(sys.laborPct),
      explain:
        sys.kind === 'joists'
          ? `Span ${fmtFt(span)} is ${settings.floorsAndRoofs.joistMaxSpanFt} ft or less, so joists at $${sys.rate}/sq ft (material only).`
          : `Span ${fmtFt(span)} is over ${settings.floorsAndRoofs.joistMaxSpanFt} ft, so floor trusses at $${sys.rate}/sq ft including material and assembly.`,
    });
  });

  // Roof structure.
  {
    const span = roofSpan(d, top);
    const pitched = d.roof.type !== 'flat';
    const area = settings.floorsAndRoofs.roofAreaIncludesOverhang
      ? roofPlanArea(top, sideOverhangs(d.roof))
      : footprintArea(top);
    const sys = pitched
      ? { kind: 'trusses' as const, rate: trussRate(settings, span), laborPct: settings.floorsAndRoofs.trussInstallLaborPct }
      : floorSystemRate(settings, span);
    const material = usd(sys.rate).mul(area);
    framingLines.push({
      id: 'roof',
      label: `Roof framing (${roofTypeName(d.roof).toLowerCase()})`,
      qty: r1(area),
      unit: 'sq ft plan',
      materialUsd: material,
      laborUsd: material.mul(sys.laborPct),
      explain:
        sys.kind === 'joists'
          ? `Flat roof spanning ${fmtFt(span)}: joists at $${sys.rate}/sq ft (material only).`
          : `${pitched ? 'Pitched roofs always use trusses' : 'Flat roof over ' + settings.floorsAndRoofs.joistMaxSpanFt + ' ft uses trusses'}. Span ${fmtFt(span)} prices at $${sys.rate}/sq ft including material and assembly.`,
    });
  }

  // Lower roofs and decks: parts of a floor the floor above does not cover.
  const lowerFinishLines: EstimateLine[] = [];
  stories.slice(0, -1).forEach((story, i) => {
    const rects = exposedRects(story, stories[i + 1]);
    if (!rects.length) return;
    const cover = story.cover ?? DEFAULT_COVER;
    const area = rects.reduce((acc, rc) => acc + rc.w * rc.h, 0);
    let framingMat = ZERO, framingLab = ZERO;
    const notes: string[] = [];
    if (cover.kind === 'deck') {
      for (const rc of rects) {
        const span = Math.min(rc.w, rc.h);
        const sys = floorSystemRate(settings, span);
        const m = usd(sys.rate).mul(rc.w * rc.h);
        framingMat = framingMat.plus(m);
        framingLab = framingLab.plus(m.mul(sys.laborPct));
        notes.push(`${fmtFt(span)} span: ${sys.kind} at $${sys.rate}/sq ft`);
      }
      framingLines.push({
        id: `deck-${i}`, label: `Deck framing, floor ${i + 1}`, qty: r1(area), unit: 'sq ft',
        materialUsd: framingMat, laborUsd: framingLab,
        explain: `The part of floor ${i + 1} not covered by floor ${i + 2} is a walkable deck, framed like a floor (${notes.join('; ')}).`,
      });
      const dk = settings.decks;
      const rail = rects.reduce((acc, rc) => acc + edgeLength(rc), 0);
      lowerFinishLines.push({
        id: `deck-surface-${i}`, label: `Deck surface, floor ${i + 1}`, qty: r1(area), unit: 'sq ft',
        ...perUnit(area, dk.surfaceMaterialUsdPerSqft, dk.surfaceLaborUsdPerSqft),
        explain: 'Waterproofing and a walking surface over the deck.',
      });
      if (rail > 0) {
        lowerFinishLines.push({
          id: `deck-rail-${i}`, label: `Deck railing, floor ${i + 1}`, qty: r1(rail), unit: 'lft',
          ...perUnit(rail, dk.railingMaterialUsdPerLft, dk.railingLaborUsdPerLft),
          explain: 'Safety railing along the open edges of the deck.',
        });
      }
      return;
    }
    // Roof: a lean-to sloping away from the floor above, or flat to match a flat main roof.
    let roofingArea = 0;
    for (const rc of rects) {
      const high = d.roof.type === 'flat' ? null : shedHighSide(rc);
      if (high) {
        const depth = shedDepth(rc, high);
        const rate = trussRate(settings, depth);
        const plan = rc.w * rc.h + d.roof.overhangFt * edgeLength(rc);
        const m = usd(rate).mul(settings.floorsAndRoofs.roofAreaIncludesOverhang ? plan : rc.w * rc.h);
        framingMat = framingMat.plus(m);
        framingLab = framingLab.plus(m.mul(settings.floorsAndRoofs.trussInstallLaborPct));
        roofingArea += plan * Math.sqrt(1 + (cover.pitch / 12) ** 2);
        notes.push(`lean-to spanning ${fmtFt(depth)}: trusses at $${rate}/sq ft`);
      } else {
        const span = Math.min(rc.w, rc.h);
        const sys = floorSystemRate(settings, span);
        const m = usd(sys.rate).mul(rc.w * rc.h);
        framingMat = framingMat.plus(m);
        framingLab = framingLab.plus(m.mul(sys.laborPct));
        roofingArea += rc.w * rc.h;
        notes.push(`flat, ${fmtFt(span)} span: ${sys.kind} at $${sys.rate}/sq ft`);
      }
    }
    framingLines.push({
      id: `lower-roof-${i}`, label: `Lower roof framing, floor ${i + 1}`, qty: r1(area), unit: 'sq ft',
      materialUsd: framingMat, laborUsd: framingLab,
      explain: `The part of floor ${i + 1} not covered by floor ${i + 2} gets its own roof (${notes.join('; ')}).`,
    });
    const lr = roofingLine(settings, d, `lower-roofing-${i}`, `Lower roofing, floor ${i + 1}`, roofingArea, 'Roof surface over the lower roof, including overhang at the building edge.');
    if (lr) lowerFinishLines.push(lr);
  });

  // ── FOUNDATION ─────────────────────────────────────────────────────────
  const fd = settings.foundation;
  const groundArea = footprintArea(ground);
  const groundPerim = exteriorPerimeter(ground);
  const foundationLines: EstimateLine[] = [];
  if (d.foundation === 'slab') {
    foundationLines.push({
      id: 'slab', label: 'Concrete slab', qty: r1(groundArea), unit: 'sq ft',
      ...perUnit(groundArea, fd.slabMaterialUsdPerSqft, fd.slabLaborUsdPerSqft),
      explain: 'Slab-on-grade under the ground floor.',
    });
  } else {
    foundationLines.push({
      id: 'piers', label: 'Piers / columns (raised house)', qty: r1(groundArea), unit: 'sq ft',
      ...perUnit(groundArea, fd.raisedPiersMaterialUsdPerSqft, fd.raisedPiersLaborUsdPerSqft),
      explain: 'Concrete piers that lift the house off the ground, common in Guyana for flooding and airflow.',
    });
  }
  // Turndowns the user drew replace the standard perimeter footing.
  if (!d.concrete?.turndowns?.length) foundationLines.push({
    id: 'footing', label: 'Perimeter footing', qty: r1(groundPerim), unit: 'lft',
    ...perUnit(groundPerim, fd.footingMaterialUsdPerLft, fd.footingLaborUsdPerLft),
    explain: 'Thickened edge / strip footing under the exterior walls.',
  });
  // Concrete the user drew: priced by volume of concrete and weight of rebar.
  for (const p of concreteTakeoff(settings, d).parts) {
    for (const it of p.items.filter((x) => x.drawn)) {
      const cost = drawnConcreteCost(settings, it);
      foundationLines.push({
        id: `concrete-${it.id}`, label: it.label, qty: Math.round(it.yd3 * 100) / 100, unit: 'yd³',
        materialUsd: usd(cost.materialUsd), laborUsd: usd(cost.laborUsd),
        explain: `${it.detail}. Concrete with its reinforcing steel, forms and labour.`,
      });
    }
  }

  // ── OTHER ──────────────────────────────────────────────────────────────
  const otherLines: EstimateLine[] = [];
  const H = d.wallHeightFt;
  let extGross = 0, extOpen = 0, intWallOneSide = 0, intOpen = 0;
  let windowArea = 0, windows = 0, extDoors = 0;
  let windowMaterial = ZERO, extDoorMaterial = ZERO;
  const styleCounts: Record<string, number> = {};
  const op = settings.openings;
  let cased = 0, arched = 0;
  const special = { pocket: 0, barn: 0, bifold: 0 };
  for (const st of stories) {
    for (const w of st.walls) {
      const L = wallLength(w);
      const ops = openingsOnWall(st, w.id);
      const openArea = ops.reduce((s, o) => s + o.widthFt * o.heightFt, 0);
      if (w.exterior) { extGross += L * H; extOpen += openArea; }
      else { intWallOneSide += L * wallHeightOf(w, H); intOpen += openArea; }
      for (const o of ops) {
        if (o.kind === 'window') {
          const style = (o.style ?? 'sliding') as keyof typeof op.windowStyleFactor;
          windows++;
          windowArea += o.widthFt * o.heightFt;
          windowMaterial = windowMaterial.plus(usd(op.windowMaterialUsdPerSqft).mul(o.widthFt * o.heightFt).mul(op.windowStyleFactor[style] ?? 1));
          styleCounts[style] = (styleCounts[style] ?? 0) + 1;
        } else {
          if (o.style === 'cased') cased++;
          else if (o.style === 'arched') arched++;
          else if (o.style === 'pocket' || o.style === 'barn' || o.style === 'bifold') special[o.style]++;
          if (w.exterior && !isOpenDoorway(o.style)) {
            extDoors++;
            extDoorMaterial = extDoorMaterial.plus(
              o.style === 'sliding' ? usd(op.slidingDoorMaterialUsdEach)
                : o.style === 'double' || o.style === 'french' ? usd(op.exteriorDoorMaterialUsdEach).mul(op.doubleDoorFactor)
                  : usd(op.exteriorDoorMaterialUsdEach),
            );
          }
        }
      }
    }
  }
  const topSpan = roofSpan(d, top);
  const topRise = roofRise(d, topSpan);
  const gableArea =
    d.roof.type === 'gable' ? topSpan * topRise // two triangles
      : d.roof.type === 'shed' ? topSpan * topRise + monoSlopeLength(d, top) * topRise // two triangles and the high wall
        : 0;
  const parapetArea = d.roof.type === 'flat' ? exteriorPerimeter(top) * d.roof.parapetFt : 0;

  {
    const pitched = d.roof.type !== 'flat';
    const slope = pitched ? Math.sqrt(1 + (d.roof.pitch / 12) ** 2) : 1;
    const area = (pitched ? roofPlanArea(top, sideOverhangs(d.roof)) : footprintArea(top)) * slope;
    const rl = roofingLine(settings, d, 'roofing', 'Roofing', area, pitched ? `Roof surface including overhang; a ${d.roof.pitch}/12 pitch adds ${Math.round((slope - 1) * 100)}% over the plan area.` : 'Flat roof surface.');
    if (rl) otherLines.push(rl);
  }
  if (windows) {
    const styles = Object.entries(styleCounts).map(([k, n]) => `${n} ${k}`).join(', ');
    otherLines.push({
      id: 'windows', label: 'Windows', qty: windows, unit: 'each',
      materialUsd: windowMaterial,
      laborUsd: usd(op.windowInstallUsdEach).mul(windows),
      explain: `${r1(windowArea)} sq ft of window (${styles}), priced by size and style, plus installation each.`,
    });
  }
  {
    // Pocket, barn and bifold doors: the frame kit, track or hardware on top of the door.
    const names = { pocket: 'Pocket door frame kits', barn: 'Barn door tracks and hardware', bifold: 'Bifold door hardware' } as const;
    for (const k of ['pocket', 'barn', 'bifold'] as const) {
      const n = special[k];
      const hw = op.doorHardware?.[k];
      if (!n || !hw) continue;
      otherLines.push({
        id: `int-doors-${k}-hw`, label: names[k], qty: n, unit: 'each',
        materialUsd: usd(hw.materialUsd).mul(n), laborUsd: usd(hw.laborUsd).mul(n),
        explain: k === 'pocket' ? 'A steel pocket frame inside the wall for each pocket door, on top of the door itself.'
          : k === 'barn' ? 'Track, rollers and stops for each barn door, on top of the door itself.'
            : 'Pivots, track and hinges for each bifold, on top of the door itself.',
      });
    }
    const each = (m: number) => usd(m);
    const openings = cased + arched * op.archedOpeningFactor;
    if (cased + arched) {
      otherLines.push({
        id: 'int-doors-cased', label: arched && !cased ? 'Arched openings' : arched ? 'Cased and arched openings' : 'Cased openings',
        qty: cased + arched, unit: 'each',
        materialUsd: each(op.casedOpeningMaterialUsdEach).mul(openings),
        laborUsd: each(op.casedOpeningLaborUsdEach).mul(openings),
        explain: `Doorways with trim and no door${arched ? `; arched ones take ${op.archedOpeningFactor}× the work for the curved head` : ''}.`,
      });
    }
  }
  if (extDoors) otherLines.push({ id: 'ext-doors', label: 'Exterior doors', qty: extDoors, unit: 'each', materialUsd: extDoorMaterial, laborUsd: usd(op.doorInstallUsdEach).mul(extDoors), explain: 'Doors in exterior walls; double and glass sliding doors cost more.' });

  // Every surface, room by room, priced from the price database.
  otherLines.push(...surfaceLines(settings, d, stories, { extraSidingSqft: gableArea + parapetArea, topCeilingSqft: footprintArea(top) }));

  otherLines.push(...lowerFinishLines);

  const al = settings.allowances;
  const tier = settings.trimTiers[trimOf(d)];
  const sf = tier?.servicesFactor ?? 1;
  const uf = tier?.utilitiesFactor ?? 1;
  const tierName = settings.trimTiers[trimOf(d)]?.label ?? '';
  otherLines.push({ id: 'electrical', label: 'Electrical', qty: r1(floorAreaSqft), unit: 'sq ft', ...perUnit(floorAreaSqft, al.electricalMaterialUsdPerSqft * sf, al.electricalLaborUsdPerSqft * sf), explain: `Allowance by floor area: panel, wiring, outlets and lights (${tierName} level).` });
  otherLines.push({ id: 'plumbing', label: 'Plumbing', qty: r1(floorAreaSqft), unit: 'sq ft', ...perUnit(floorAreaSqft, al.plumbingMaterialUsdPerSqft * sf, al.plumbingLaborUsdPerSqft * sf), explain: `Allowance by floor area: supply and drain piping (${tierName} level).` });
  if (al.waterStorageUsd > 0) otherLines.push({ id: 'water', label: 'Water tank and pump', qty: 1, unit: 'each', materialUsd: usd(al.waterStorageUsd * uf), laborUsd: ZERO, explain: `Allowance per house, installed (${tierName} level).` });
  if (al.septicUsd > 0) otherLines.push({ id: 'septic', label: 'Septic tank and soakaway', qty: 1, unit: 'each', materialUsd: usd(al.septicUsd * uf), laborUsd: ZERO, explain: `Allowance per house, installed (${tierName} level).` });

  // ── GALLERIES, PORCHES, STAIRS, CARPORTS, COLUMNS ──────────────────────
  const pc = settings.porches;
  let porchEdge = 0;
  stories.forEach((st, i) => {
    for (const p of st.porches ?? []) {
      const area = p.w * p.h;
      const sides = porchSides(p, st);
      const edge = edgeLength({ ...p, sides });
      porchEdge += edge;
      const onGround = i === 0 && d.foundation === 'slab';
      const label = i === 0 ? (onGround ? 'Porch' : 'Gallery') : `Balcony, floor ${i + 1}`;
      if (onGround) {
        foundationLines.push({ id: `porch-slab-${p.id}`, label: `${label} slab`, qty: r1(area), unit: 'sq ft', ...perUnit(area, pc.groundSlabMaterialUsdPerSqft, pc.groundSlabLaborUsdPerSqft), explain: 'Concrete slab for a porch on the ground.' });
      } else {
        const span = Math.min(p.w, p.h);
        const sys = floorSystemRate(settings, span);
        const m = usd(sys.rate).mul(area);
        framingLines.push({ id: `porch-floor-${p.id}`, label: `${label} floor framing`, qty: r1(area), unit: 'sq ft', materialUsd: m, laborUsd: m.mul(sys.laborPct), explain: `Framed like a floor: ${fmtFt(span)} span, ${sys.kind} at $${sys.rate}/sq ft.` });
        otherLines.push({ id: `porch-surface-${p.id}`, label: `${label} floor surface`, qty: r1(area), unit: 'sq ft', ...perUnit(area, settings.decks.surfaceMaterialUsdPerSqft, settings.decks.surfaceLaborUsdPerSqft), explain: 'Waterproofing and tile on the open floor.' });
        const cols = columnCount(sides, p, pc.columnSpacingFt);
        foundationLines.push({ id: `porch-cols-${p.id}`, label: `${label} columns`, qty: cols, unit: 'each', ...perUnit(cols, pc.columnMaterialUsdEach, pc.columnLaborUsdEach), explain: `Columns along the open sides, about every ${pc.columnSpacingFt} ft, with footings.` });
      }
      if (p.railing && edge > 0) {
        otherLines.push({ id: `porch-rail-${p.id}`, label: `${label} railing`, qty: r1(edge), unit: 'lft', ...perUnit(edge, settings.decks.railingMaterialUsdPerLft, settings.decks.railingLaborUsdPerLft), explain: 'Railing along the open sides.' });
      }
      if (p.roof !== 'none') {
        const high = (Object.keys(sides) as (keyof typeof sides)[]).find((k) => sides[k] === 'wall');
        const depth = high === 'top' || high === 'bottom' ? p.h : high ? p.w : Math.min(p.w, p.h);
        const covered = p.roof === 'main' || p.roof === 'gable';
        const roofSys = p.roof === 'lean-to' || covered
          ? { kind: 'trusses' as const, rate: trussRate(settings, depth), laborPct: settings.floorsAndRoofs.trussInstallLaborPct }
          : floorSystemRate(settings, Math.min(p.w, p.h));
        const m = usd(roofSys.rate).mul(area);
        framingLines.push({ id: `porch-roof-${p.id}`, label: `${label} roof framing`, qty: r1(area), unit: 'sq ft', materialUsd: m, laborUsd: m.mul(roofSys.laborPct), explain: p.roof === 'main' ? `Covered by the main roof carried over it: trusses spanning ${fmtFt(depth)}, $${roofSys.rate}/sq ft.` : p.roof === 'gable' ? `Small gable roof over it: trusses at $${roofSys.rate}/sq ft.` : p.roof === 'lean-to' ? `Lean-to roof spanning ${fmtFt(depth)} from the house: $${roofSys.rate}/sq ft.` : `Flat roof: ${roofSys.kind} at $${roofSys.rate}/sq ft.` });
        const ra = area * (p.roof === 'lean-to' ? Math.sqrt(1 + (p.pitch / 12) ** 2) : covered ? Math.sqrt(1 + ((d.roof.pitch || 4) / 12) ** 2) : 1);
        const prl = roofingLine(settings, d, `porch-roofing-${p.id}`, `${label} roofing`, ra, `Roofing over the ${label.toLowerCase()}.`);
        if (prl) otherLines.push(prl);
      }
    }
  });

  // Columns under any part of an upper floor that overhangs the floor below.
  stories.slice(1).forEach((st, k) => {
    const below = stories[k]!;
    const over = exposedRects(st, below);
    if (!over.length) return;
    const cols = over.reduce((n, r) => n + columnCount(r.sides, r, pc.columnSpacingFt), 0);
    const area = over.reduce((a, r) => a + r.w * r.h, 0);
    foundationLines.push({ id: `overhang-cols-${k + 1}`, label: `Columns under floor ${k + 2}`, qty: cols, unit: 'each', ...perUnit(cols, pc.columnMaterialUsdEach, pc.columnLaborUsdEach), explain: `${Math.round(area)} sq ft of floor ${k + 2} reaches past the floor below and stands on columns.` });
  });

  if (d.fretwork) {
    const len = porchEdge + extDoors * pc.fretworkPerDoorFt;
    if (len > 0) otherLines.push({ id: 'fretwork', label: 'Fretwork', qty: r1(len), unit: 'lft', ...perUnit(len, pc.fretworkMaterialUsdPerLft, pc.fretworkLaborUsdPerLft), explain: 'Decorative fretwork along gallery edges and over exterior doors, the classic Guyanese detail.' });
  }

  const sp = settings.stairs;
  for (const stair of d.stairs ?? []) {
    const g = stairGeometry(d, stair);
    const risers = Math.max(1, Math.ceil(((g.top - g.bottom) * 12) / sp.riserIn - 1e-6));
    const centre = { x: g.rect.x + g.rect.w / 2, y: g.rect.y + g.rect.h / 2 };
    const fp0 = footprintPolygon(stories[0]!);
    const ext = isOutsideStair(stair) && !(fp0 && pointInPolygon(centre, fp0));
    otherLines.push({
      id: `stair-${stair.id}`, label: ext ? `Outside stair to floor ${stair.from + 2}` : stair.from < 0 ? 'Main stair, ground up to floor 1' : `Stair, floor ${stair.from + 1} to ${stair.from + 2}`, qty: risers, unit: 'risers',
      ...perUnit(risers, ext ? sp.exteriorMaterialUsdPerRiser : sp.interiorMaterialUsdPerRiser, ext ? sp.exteriorLaborUsdPerRiser : sp.interiorLaborUsdPerRiser),
      explain: `${risers} steps of about ${sp.riserIn}" to climb ${r1(g.top - g.bottom)} ft, ${stair.widthFt} ft wide, with handrails.`,
    });
  }

  const cp = settings.carports;
  for (const c of d.carports ?? []) {
    const area = c.w * c.h;
    framingLines.push({ id: `carport-${c.id}`, label: 'Carport structure', qty: r1(area), unit: 'sq ft', ...perUnit(area, cp.structureMaterialUsdPerSqft, cp.structureLaborUsdPerSqft), explain: 'Steel posts, beams and a flat roof frame.' });
    if (cp.slabMaterialUsdPerSqft > 0) foundationLines.push({ id: `carport-slab-${c.id}`, label: 'Carport slab', qty: r1(area), unit: 'sq ft', ...perUnit(area, cp.slabMaterialUsdPerSqft, cp.slabLaborUsdPerSqft), explain: 'Concrete parking slab.' });
    const crl = roofingLine(settings, d, `carport-roofing-${c.id}`, 'Carport roofing', area, 'Roofing on the carport.');
    if (crl) otherLines.push(crl);
  }

  // Labour on everything but the steel framing follows the price tier
  // (local crews vs. a full contractor). Framing keeps its own labour rule.
  const lf = settings.trimTiers[trimOf(d)]?.laborFactor ?? 1;
  const scaleLabour = (l: EstimateLine): EstimateLine => (lf === 1 ? l : { ...l, laborUsd: l.laborUsd.mul(lf) });
  // Items the client turned off (advanced mode) leave the estimate.
  const off = new Set(d.specs?.exclude ?? []);
  const kept = (sectionId: SectionId) => (l: EstimateLine) => {
    const scope = scopeOf(sectionId, l.id);
    return !scope || !off.has(scope);
  };
  const foundationKept = off.has('foundation') ? [] : foundationLines.filter(kept('foundation')).map(scaleLabour);
  const otherKept = otherLines.filter(kept('other')).map(scaleLabour);
  const overheadPct = settings.trimTiers[trimOf(d)]?.overheadPct ?? 0;
  if (overheadPct > 0 && !off.has('overhead')) {
    const base = sum([...framingLines, ...foundationKept, ...otherKept].map((l) => l.materialUsd.plus(l.laborUsd)));
    otherKept.push({
      id: 'overhead', label: 'Builder overhead and profit', qty: Math.round(overheadPct * 1000) / 10, unit: '%',
      materialUsd: ZERO, laborUsd: base.mul(overheadPct),
      explain: `A contractor's site supervision, insurance, permits handling and profit (${tierName} level).`,
    });
  }

  const sections = [
    section('framing', 'Framing', framingLines),
    section('foundation', 'Foundation', foundationKept),
    section('other', 'Finishes and other', otherKept),
  ];

  const parts: PricedPart[] = aggregateParts(settings, pieces).map((p) => {
    const unit = steelPricePerLft(settings, p.code);
    return {
      ...p,
      pricePerLftUsd: unit.pricePerLft,
      totalUsd: unit.pricePerLft.mul(p.lft),
      weightLb: unit.weightPerFtLb * p.lft,
    };
  });
  stats.steelWeightLb = parts.reduce((s, p) => s + p.weightLb, 0);

  const materialUsd = sum(sections.map((s) => s.materialUsd));
  const laborUsd = sum(sections.map((s) => s.laborUsd));
  const totalUsd = materialUsd.plus(laborUsd);

  // The same house in concrete block with concrete floors: swap the steel
  // walls, framed floors and outside cladding for block walls (plastered
  // outside) and suspended concrete slabs, on heavier foundations.
  const cb = settings.concreteBlock;
  const lineTotal = (l: EstimateLine) => l.materialUsd.plus(l.laborUsd);
  const steelWalls = sum(framingLines.filter((l) => l.id.startsWith('walls-') || l.id === 'roof-walls').map(lineTotal));
  const framedFloors = framingLines.filter((l) => l.id.startsWith('floor-'));
  const framedFloorCost = sum(framedFloors.map(lineTotal));
  const framedFloorArea = framedFloors.reduce((a, l) => a + l.qty, 0);
  const cladding = sum(otherLines.filter((l) => l.id.startsWith('siding-')).map(lineTotal));
  const extNetArea = Math.max(0, extGross - extOpen) + gableArea + parapetArea;
  const blockArea = extGross + gableArea + parapetArea + intWallOneSide;
  const blockWalls = usd(cb.blockWallMaterialUsdPerSqft + cb.blockWallLaborUsdPerSqft).mul(blockArea);
  const plaster = usd(cb.plasterMaterialUsdPerSqft + cb.plasterLaborUsdPerSqft).mul(extNetArea);
  const slabs = usd(cb.concreteFloorMaterialUsdPerSqft + cb.concreteFloorLaborUsdPerSqft).mul(framedFloorArea);
  const foundationTotal = sections[1]!.totalUsd;
  const extraFoundation = foundationTotal.mul(Math.max(0, cb.foundationFactor - 1));
  const blockTotal = totalUsd.minus(steelWalls).minus(framedFloorCost).minus(cladding).plus(blockWalls).plus(plaster).plus(slabs).plus(extraFoundation);
  const concreteBlock = {
    totalUsd: blockTotal,
    explain: [
      `${Math.round(blockArea).toLocaleString()} sq ft of block walls with columns and beams instead of steel framing`,
      `Plaster render outside instead of cladding`,
      ...(framedFloorArea > 0 ? [`${Math.round(framedFloorArea).toLocaleString()} sq ft of concrete floor slab instead of framed floors`] : []),
      `Heavier foundations (×${cb.foundationFactor})`,
    ],
  };

  return {
    status: 'ok',
    messages: [],
    sections,
    parts,
    pieces,
    stats,
    materialUsd,
    laborUsd,
    totalUsd,
    concreteBlock,
  };
};

export const perSqft = (e: Estimate): Money =>
  e.stats.floorAreaSqft > 0 ? e.totalUsd.div(e.stats.floorAreaSqft) : new Decimal(0);
