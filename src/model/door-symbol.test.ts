import { describe, expect, it } from 'vitest';
import { doorSymbol } from './door-symbol';
import type { Opening, Wall } from './types';

const wall: Wall = { id: 'w', a: { x: 0, y: 0 }, b: { x: 10, y: 0 }, exterior: true } as Wall;
const door = (extra: Partial<Opening> = {}): Opening =>
  ({ id: 'd', wallId: 'w', kind: 'door', offsetFt: 5, widthFt: 3, heightFt: 7, sillFt: 0, ...extra });

describe('door swing flips', () => {
  it('opens to one side by default and the other when flipped', () => {
    const a = doorSymbol(wall, door(), 0.5).leaves[0]!;
    const b = doorSymbol(wall, door({ swingFlip: true }), 0.5).leaves[0]!;
    expect(Math.sign(a.tip.y)).toBe(-Math.sign(b.tip.y));
  });
  it('moves the hinge to the other end', () => {
    expect(doorSymbol(wall, door(), 0.5).leaves[0]!.hinge.x).toBeCloseTo(3.5);
    expect(doorSymbol(wall, door({ hingeFlip: true }), 0.5).leaves[0]!.hinge.x).toBeCloseTo(6.5);
  });
  it('flips both leaves of a double door', () => {
    const l = doorSymbol(wall, door({ style: 'double', swingFlip: true }), 0.5).leaves;
    expect(l).toHaveLength(2);
    expect(l.every((x) => x.tip.y < 0)).toBe(true);
  });
});
