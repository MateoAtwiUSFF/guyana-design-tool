import { describe, expect, it } from 'vitest';
import { estimate } from '../estimator/estimate';
import { DEFAULT_SETTINGS as S } from '../estimator/settings';
import { TEMPLATES } from '../templates/catalog';
import { DOOR_STYLES } from './door-styles';
import { doorSymbol } from './door-symbol';
import type { Opening, Wall } from './types';

const wall: Wall = { id: 'w', a: { x: 0, y: 0 }, b: { x: 20, y: 0 }, exterior: false };

describe('door styles', () => {
  for (const d of DOOR_STYLES) {
    it(`${d.label}: a finite plan symbol near the doorway`, () => {
      const o: Opening = { id: 'o', wallId: 'w', kind: 'door', offsetFt: 10, widthFt: d.widthFt, heightFt: 7, sillFt: 0, style: d.id };
      const sym = doorSymbol(wall, o, 0.45);
      const pts = [...sym.leaves.flatMap((l) => l.leaf), ...sym.panels.flat(), ...sym.strokes.flatMap((s) => s.pts)];
      if (d.slabs > 0) expect(pts.length).toBeGreaterThan(0);
      for (const p of pts) {
        expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
        expect(Math.abs(p.x - 10)).toBeLessThan(d.widthFt * 2 + 1);
        expect(Math.abs(p.y)).toBeLessThan(d.widthFt + 1);
      }
    });
  }

  it('cased openings and pocket doors are priced their own way', () => {
    const d = TEMPLATES[0]!.build();
    const st = d.stories[0]!;
    const inside = st.openings.filter((o) => o.kind === 'door' && !st.walls.find((w) => w.id === o.wallId)!.exterior);
    expect(inside.length).toBeGreaterThan(1);
    const lineIds = (x: ReturnType<typeof estimate>) => (x.status === 'ok' ? x.sections.flatMap((s) => s.lines.map((l) => l.id)) : []);
    const before = estimate(S, d);
    inside[0]!.style = 'arched';
    inside[1]!.style = 'pocket';
    const after = estimate(S, d);
    expect(lineIds(after)).toContain('int-doors-cased');
    expect(lineIds(after)).toContain('int-doors-pocket-hw');
    expect(lineIds(before)).not.toContain('int-doors-cased');
  });
});
