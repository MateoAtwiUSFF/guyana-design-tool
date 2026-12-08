import { describe, expect, it } from 'vitest';
import type { RoofDesign } from '../model/types';
import { monoSlopeRoof } from './roof-geometry';

const b = { minX: 0, minY: 0, maxX: 30, maxY: 20, width: 30, depth: 20 };
const roof = (o: RoofDesign['overhangs'], highSide: RoofDesign['highSide'] = 'back'): RoofDesign =>
  ({ type: 'shed', pitch: 3, overhangFt: 1, parapetFt: 0, ridgeAxis: 'auto', highSide, overhangs: o });

describe('mono-slope geometry', () => {
  it('is one plane, high at the back, meeting the front wall at the wall plate', () => {
    const m = monoSlopeRoof(b, roof({ front: 2, back: 1, left: 0.5, right: 3 }), 9);
    const pts = m.roof.flat();
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[2]);
    expect(Math.min(...xs)).toBeCloseTo(-0.5);
    expect(Math.max(...xs)).toBeCloseTo(33);
    expect(Math.min(...zs)).toBeCloseTo(-1);
    expect(Math.max(...zs)).toBeCloseTo(22);
    // Height falls 3/12 toward the front (plan y = z here): y = 9 + (20 - z) × 0.25.
    for (const p of pts) expect(p[1]).toBeCloseTo(9 + (20 - p[2]) * 0.25);
    // High wall (quad) and two end triangles.
    expect(m.gables.length).toBe(4);
  });

  it('turns with the high side', () => {
    const m = monoSlopeRoof(b, roof({}, 'left'), 9);
    for (const p of m.roof.flat()) expect(p[1]).toBeCloseTo(9 + (30 - p[0]) * 0.25);
  });
});
