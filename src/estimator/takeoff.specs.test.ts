import { describe, expect, it } from 'vitest';
import { emptyStory, newDesign, rectWalls, sampleDesign } from '../model/factory';
import { buildBom, bomCsv } from './bom';
import { estimate } from './estimate';
import { DEFAULT_SETTINGS as S } from './settings';

const total = (d: ReturnType<typeof newDesign>) => estimate(S, d).totalUsd.toNumber();

describe('finish levels and the surface takeoff', () => {
  it('Pleasant < Comfortable < Extensive for the same house', () => {
    const d = sampleDesign(S);
    const p = total({ ...d, specs: { trim: 'pleasant' } });
    const c = total({ ...d, specs: { trim: 'comfortable' } });
    const x = total({ ...d, specs: { trim: 'extensive' } });
    expect(p).toBeLessThan(c);
    expect(c).toBeLessThan(x);
  });

  it('floors add up to the floor area, room by room plus halls', () => {
    const d = sampleDesign(S);
    const e = estimate(S, d);
    const floorSqft = e.sections[2]!.lines.filter((l) => l.id.startsWith('floor-')).reduce((a, l) => a + l.qty, 0);
    expect(floorSqft).toBeCloseTo(768, 0);
  });

  it("kitchens and bathrooms use the finish level's wet-area materials", () => {
    const d = { ...sampleDesign(S), specs: { trim: 'extensive' as const } };
    const e = estimate(S, d);
    const labels = e.sections[2]!.lines.map((l) => l.label).join(' | ');
    expect(labels).toContain('Marble-look porcelain');
    expect(labels).toContain('Wood-look porcelain');
  });

  it("a room's own floor choice overrides the finish level", () => {
    const d = sampleDesign(S);
    d.stories[0]!.rooms[0]!.finishes = { flooring: 'vinyl-plank' };
    const line = estimate(S, d).sections[2]!.lines.find((l) => l.id === 'floor-vinyl-plank');
    expect(line?.qty).toBeCloseTo(192, 0); // 16 x 12 bedroom
  });

  it('a custom material can be added and used', () => {
    const d = sampleDesign(S);
    d.customMaterials = [{ id: 'my-tile', name: 'My tile', category: 'flooring', measure: 'sqft', unit: 'sq ft', coverage: 1, materialUsd: 10, laborUsd: 0, wastePct: 0, note: '' }];
    d.specs = { trim: 'pleasant', flooring: 'my-tile' };
    const line = estimate(S, d).sections[2]!.lines.find((l) => l.id === 'floor-my-tile')!;
    expect(line.materialUsd.toNumber()).toBeCloseTo(line.qty * 10, 1);
  });

  it('per-wall siding overrides the house siding', () => {
    const d = newDesign(S);
    d.stories[0]!.walls = rectWalls(0, 0, 20, 20);
    d.stories[0]!.walls[0]!.siding = 'vinyl';
    const ids = estimate(S, d).sections[2]!.lines.map((l) => l.id);
    expect(ids).toContain('siding-vinyl');
    expect(ids).toContain('siding-cement-board');
  });
});

describe('concrete block comparison', () => {
  it('gives a concrete block price for the same house', () => {
    const e = estimate(S, sampleDesign(S));
    expect(e.concreteBlock).not.toBeNull();
    expect(e.concreteBlock!.totalUsd.gt(0)).toBe(true);
    expect(e.concreteBlock!.totalUsd.toNumber()).not.toBeCloseTo(e.totalUsd.toNumber(), 0);
  });

  it('counts concrete floors on two-storey houses', () => {
    const d = newDesign(S);
    d.stories = [{ ...emptyStory(), walls: rectWalls(0, 0, 30, 20) }, { ...emptyStory(), walls: rectWalls(0, 0, 30, 20) }];
    expect(estimate(S, d).concreteBlock!.explain.join(' ')).toContain('concrete floor slab');
  });
});

describe('materials list', () => {
  it('adds up to the estimate total and lists the steel parts', () => {
    const e = estimate(S, sampleDesign(S));
    const rows = buildBom(e);
    const sumRows = rows.reduce((a, r) => a + r.materialUsd.toNumber() + r.laborUsd.toNumber(), 0);
    expect(sumRows).toBeCloseTo(e.totalUsd.toNumber(), 2);
    expect(rows.some((r) => r.item.startsWith('362S162-33'))).toBe(true);
  });

  it('exports a CSV in GYD with a total row', () => {
    const e = estimate(S, sampleDesign(S));
    const csv = bomCsv(buildBom(e), 208.5, 'Test');
    expect(csv.split('\n')[1]).toContain('Unit price (GYD)');
    expect(csv).toContain('TOTAL');
  });
});
