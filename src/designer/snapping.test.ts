import { describe, expect, it } from 'vitest';
import { angleTolFor, gridStepFor, snapPoint } from './snapping';

const ZOOMED_OUT = 8; // px per ft: whole house on a phone
const ZOOMED_IN = 60;

describe('zoom-aware snapping', () => {
  it('uses a coarser grid zoomed out and a finer one zoomed in', () => {
    expect(gridStepFor(ZOOMED_OUT, true)).toBe(2);
    expect(gridStepFor(ZOOMED_IN, true)).toBe(0.5);
    expect(gridStepFor(120, false)).toBe(0.25);
    expect(gridStepFor(ZOOMED_OUT, false)).toBeGreaterThanOrEqual(gridStepFor(ZOOMED_OUT * 4, false));
  });

  it('locks to straight over a wider angle when zoomed out, and wider for touch', () => {
    expect(angleTolFor(ZOOMED_OUT, true)).toBeGreaterThan(angleTolFor(ZOOMED_IN, true));
    expect(angleTolFor(30, true)).toBeGreaterThan(angleTolFor(30, false));
  });

  it('a 12° wobble locks horizontal zoomed out, but not zoomed in', () => {
    const anchor = { x: 0, y: 0 };
    const raw = { x: 20 * Math.cos((12 * Math.PI) / 180), y: 20 * Math.sin((12 * Math.PI) / 180) };
    const out = snapPoint(raw, { scale: ZOOMED_OUT, coarse: true, corners: [], anchor });
    expect(out.p.y).toBe(0);
    expect(out.guide).not.toBeNull();
    const inn = snapPoint(raw, { scale: ZOOMED_IN, coarse: true, corners: [], anchor });
    expect(inn.p.y).not.toBe(0);
  });

  it('snaps length along the locked line to the grid step', () => {
    const r = snapPoint({ x: 13.3, y: 0.4 }, { scale: ZOOMED_OUT, coarse: true, corners: [], anchor: { x: 0, y: 0 } });
    expect(r.p).toEqual({ x: 14, y: 0 });
  });

  it('jumps to a nearby corner first', () => {
    const r = snapPoint({ x: 10.8, y: 10.6 }, { scale: ZOOMED_OUT, coarse: true, corners: [{ x: 10, y: 10 }], anchor: { x: 0, y: 10 } });
    expect(r.p).toEqual({ x: 10, y: 10 });
  });

  it('lines up with a corner across the room while locked', () => {
    // Drawing up from (0,0); a corner at x=20 elsewhere should not pull a vertical line,
    // but a horizontal line ending near x=20 should land exactly on it.
    const r = snapPoint({ x: 19.2, y: 30.5 }, { scale: 20, coarse: true, corners: [{ x: 20, y: 0 }], anchor: { x: 0, y: 30 } });
    expect(r.p).toEqual({ x: 20, y: 30 });
  });
});

describe('simple mode: 15° steps', () => {
  const opts = (scale: number) => ({ scale, coarse: true, corners: [], anchor: { x: 0, y: 0 }, angleStepDeg: 15 });
  const at = (deg: number, len: number) => ({ x: len * Math.cos((deg * Math.PI) / 180), y: len * Math.sin((deg * Math.PI) / 180) });
  const angleOf = (p: { x: number; y: number }) => (Math.atan2(p.y, p.x) * 180) / Math.PI;

  it('locks every line to the nearest 15°, even zoomed in', () => {
    for (const deg of [3, 22, 37, 52, 68, 100, 170, -40]) {
      const r = snapPoint(at(deg, 20), opts(80));
      const a = angleOf(r.p);
      expect(Math.abs(a / 15 - Math.round(a / 15))).toBeLessThan(1e-6);
      expect(Math.round(a)).toBe(Math.round(deg / 15) * 15);
    }
  });

  it('snaps length along the locked line to the grid', () => {
    const r = snapPoint(at(31, 13.3), opts(8)); // 2 ft grid zoomed out
    expect(Math.hypot(r.p.x, r.p.y)).toBeCloseTo(14);
    expect(Math.round(angleOf(r.p))).toBe(30);
  });

  it('a corner off the 15° line does not break the angle', () => {
    const r = snapPoint({ x: 10, y: 1.5 }, { ...opts(20), corners: [{ x: 10, y: 1.6 }] });
    const a = angleOf(r.p);
    expect(Math.abs(a / 15 - Math.round(a / 15))).toBeLessThan(1e-6);
    expect(r.p).not.toEqual({ x: 10, y: 1.6 });
  });

  it('finishes exactly on a corner that lies on the locked line', () => {
    const r = snapPoint({ x: 9.6, y: 0.3 }, { ...opts(20), corners: [{ x: 10, y: 0 }] });
    expect(r.p).toEqual({ x: 10, y: 0 });
  });
});
