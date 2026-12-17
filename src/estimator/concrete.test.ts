import { describe, expect, it } from 'vitest';
import { concreteOf, footingsUnderColumns, turndownsAlongEdges } from '../model/concrete-edit';
import { TEMPLATES } from '../templates/catalog';
import { concreteTakeoff } from './concrete';
import { estimate } from './estimate';
import { DEFAULT_SETTINGS as S } from './settings';

const compact = () => TEMPLATES.find((t) => t.name === 'Compact Modern')!.build();

describe('concrete takeoff', () => {
  it('a slab house: slab and perimeter footing, steel walls, block equivalent', () => {
    const d = compact();
    const t = concreteTakeoff(S, d);
    const slab = t.parts.find((p) => p.id === 'slab')!;
    // 650 sq ft × 4 in ≈ 8 yd³ for the house slab.
    expect(slab.items.find((i) => i.id === 'house-slab')!.yd3).toBeCloseTo((650 * 4) / 12 / 27, 0);
    expect(t.parts.find((p) => p.id === 'foundation')!.items[0]!.id).toBe('perimeter');
    expect(t.parts.find((p) => p.id === 'walls')!.yd3).toBe(0);
    expect(t.block.blocks).toBeGreaterThan(1000);
    expect(t.rebarLb).toBeGreaterThan(0);
    expect(t.bars.every((b) => b.lengths > 0)).toBe(true);
  });

  it('drawn concrete is measured, priced, and turndowns replace the perimeter footing', () => {
    const d = compact();
    const before = estimate(S, d);
    const c = concreteOf(d);
    c.columns.push({ id: 'c1', x: -10, y: 0, sizeIn: 12, heightFt: 9 });
    c.beams.push({ id: 'b1', a: { x: -10, y: 0 }, b: { x: -10, y: 10 }, widthIn: 8, depthIn: 12, topFt: 9 });
    c.slabs.push({ id: 's1', pts: [{ x: -20, y: 0 }, { x: -12, y: 0 }, { x: -12, y: 10 }, { x: -20, y: 10 }], thicknessIn: 4 });
    expect(footingsUnderColumns(d)).toBe(1);
    expect(footingsUnderColumns(d)).toBe(0); // only once
    expect(turndownsAlongEdges(d)).toBeGreaterThanOrEqual(4);
    const t = concreteTakeoff(S, d);
    const ids = t.parts.flatMap((p) => p.items.map((i) => i.id));
    expect(ids).toEqual(expect.arrayContaining(['col-c1', 'beam-b1', 'slab-s1', 'footings', 'turndowns']));
    expect(ids).not.toContain('perimeter');
    // Column 1 ft × 1 ft × 9 ft = 9 ft³.
    expect(t.parts.find((p) => p.id === 'columns')!.items.find((i) => i.id === 'col-c1')!.yd3).toBeCloseTo(9 / 27, 5);
    const after = estimate(S, d);
    expect(after.status).toBe('ok');
    if (before.status === 'ok' && after.status === 'ok') expect(after.totalUsd.gt(before.totalUsd)).toBe(true);
  });
});
