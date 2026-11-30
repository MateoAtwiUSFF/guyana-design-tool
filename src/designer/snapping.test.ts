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
