import { describe, expect, it } from 'vitest';
import { sampleDesign } from './factory';
import { autoBoundary, buildingBounds, buildingOutsideLot, isAutoSite, setbacks, siteBoundary, siteStats } from './site';

describe('site boundary', () => {
  const d = sampleDesign();
  const b = buildingBounds(d)!;

  it('is automatic until drawn, with room on every side', () => {
    expect(isAutoSite(d)).toBe(true);
    const lot = autoBoundary(d);
    expect(lot).toHaveLength(4);
    const s = Object.fromEntries(setbacks(d).map((x) => [x.side, x.ft]));
    expect(s.front).toBeGreaterThanOrEqual(20);
    expect(s.back).toBeGreaterThanOrEqual(15);
    expect(s.left).toBeGreaterThanOrEqual(10);
    expect(s.right).toBeGreaterThanOrEqual(10);
    // Rounded to whole 5 ft.
    for (const p of lot) { expect(Math.abs(p.x % 5)).toBe(0); expect(Math.abs(p.y % 5)).toBe(0); }
    expect(buildingOutsideLot(d)).toBe(false);
  });

  it('uses the drawn boundary and measures setbacks to it', () => {
    const drawn = structuredClone(d);
    drawn.site = { boundary: [{ x: b.minX - 5, y: b.minY - 8 }, { x: b.maxX + 6, y: b.minY - 8 }, { x: b.maxX + 6, y: b.maxY + 30 }, { x: b.minX - 5, y: b.maxY + 30 }] };
    expect(isAutoSite(drawn)).toBe(false);
    expect(siteBoundary(drawn)).toEqual(drawn.site.boundary);
    const s = Object.fromEntries(setbacks(drawn).map((x) => [x.side, x.ft]));
    expect(s.left).toBeCloseTo(5);
    expect(s.right).toBeCloseTo(6);
    expect(s.back).toBeCloseTo(8);
    expect(s.front).toBeCloseTo(30);
    const st = siteStats(drawn);
    expect(st.lotSqft).toBeCloseTo((b.width + 11) * (b.depth + 38));
    expect(st.coverage).toBeGreaterThan(0);
    expect(st.coverage).toBeLessThan(1);
  });

  it('notices a building that sticks out of the lot', () => {
    const tight = structuredClone(d);
    tight.site = { boundary: [{ x: b.minX + 2, y: b.minY }, { x: b.maxX, y: b.minY }, { x: b.maxX, y: b.maxY }, { x: b.minX + 2, y: b.maxY }] };
    expect(buildingOutsideLot(tight)).toBe(true);
  });
});
