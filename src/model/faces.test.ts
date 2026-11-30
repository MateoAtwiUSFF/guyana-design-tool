import { describe, expect, it } from 'vitest';
import { applySimpleRules, findFaces } from './faces';
import { emptyStory, rectWalls } from './factory';
import { polygonArea } from './geometry';
import type { Wall } from './types';

const seg = (x1: number, y1: number, x2: number, y2: number, exterior = true): Wall => ({ id: `w${x1}${y1}${x2}${y2}`, a: { x: x1, y: y1 }, b: { x: x2, y: y2 }, exterior });

describe('simple-mode faces', () => {
  it('a closed rectangle makes one enclosed space', () => {
    const faces = findFaces(rectWalls(0, 0, 20, 10));
    expect(faces).toHaveLength(1);
    expect(polygonArea(faces[0]!)).toBeCloseTo(200);
  });

  it('a wall across the middle (tee junctions) makes two spaces', () => {
    const faces = findFaces([...rectWalls(0, 0, 20, 10), seg(8, 0, 8, 10)]);
    expect(faces.map(polygonArea).sort((a, b) => a - b)).toEqual([80, 120]);
  });

  it('an open outline makes no space yet', () => {
    expect(findFaces([seg(0, 0, 10, 0), seg(10, 0, 10, 10), seg(10, 10, 0, 10)])).toHaveLength(0);
  });

  it('a dangling wall inside a room does not split it', () => {
    const faces = findFaces([...rectWalls(0, 0, 20, 10), seg(10, 0, 10, 5)]);
    expect(faces).toHaveLength(1);
  });
});

describe('simple-mode rules', () => {
  it('walls inside the shape become inside walls; the outline stays outside', () => {
    const st = { ...emptyStory(), walls: [...rectWalls(0, 0, 30, 20), seg(15, 0, 15, 20)] };
    const out = applySimpleRules(st);
    expect(out.walls.filter((w) => w.exterior)).toHaveLength(4);
    expect(out.walls.find((w) => w.id === 'w1501520')!.exterior).toBe(false);
  });

  it('a wall turns back into an outside wall when it ends up on the outside', () => {
    // Inside wall between two rooms; remove the right half of the house and it becomes the outline.
    const st = { ...emptyStory(), walls: [seg(0, 0, 15, 0), seg(15, 0, 15, 20, false), seg(15, 20, 0, 20), seg(0, 20, 0, 0)] };
    const out = applySimpleRules(st);
    expect(out.walls.every((w) => w.exterior)).toBe(true);
  });

  it('creates a room for every enclosed space, and keeps a room the user renamed', () => {
    const st = { ...emptyStory(), walls: [...rectWalls(0, 0, 30, 20), seg(15, 0, 15, 20)] };
    const first = applySimpleRules(st);
    expect(first.rooms).toHaveLength(2);
    expect(first.rooms.every((r) => r.auto && r.poly)).toBe(true);
    const renamed = { ...first, rooms: first.rooms.map((r, i) => (i === 0 ? { ...r, name: 'My office', type: 'other' as const } : r)) };
    // Move the dividing wall: the rooms follow, keeping their names.
    const moved = { ...renamed, walls: renamed.walls.map((w) => (w.id === 'w1501520' ? { ...w, a: { x: 12, y: 0 }, b: { x: 12, y: 20 } } : w)) };
    const again = applySimpleRules(moved);
    expect(again.rooms).toHaveLength(2);
    expect(again.rooms.find((r) => r.name === 'My office')).toBeTruthy();
  });

  it('removing the dividing wall leaves one room', () => {
    const st = applySimpleRules({ ...emptyStory(), walls: [...rectWalls(0, 0, 30, 20), seg(15, 0, 15, 20)] });
    const out = applySimpleRules({ ...st, walls: st.walls.filter((w) => w.id !== 'w1501520') });
    expect(out.rooms).toHaveLength(1);
  });
});
