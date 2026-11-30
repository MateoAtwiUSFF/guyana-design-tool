import { describe, expect, it } from 'vitest';
import { estimate } from '../estimator/estimate';
import { DEFAULT_SETTINGS as S } from '../estimator/settings';
import { outlinePolygon, wallLength } from '../model/geometry';
import { stairGeometry } from '../model/levels';
import { TEMPLATES } from './catalog';

// Government minimums (CH&PA, Sept 2025).
const MIN: Record<string, { area: number; beds: number }> = {
  'Low Income': { area: 650, beds: 2 },
  'Moderate Income': { area: 800, beds: 2 },
  'Middle Income': { area: 1200, beds: 3 },
  'High Income': { area: 1800, beds: 3 },
  'Young Professional': { area: 2200, beds: 3 },
};

describe('starting designs', () => {
  it('has a Modern and a Classic design for each of the five sizes', () => {
    for (const cat of Object.keys(MIN)) {
      expect(TEMPLATES.filter((t) => t.category === cat).map((t) => t.style).sort()).toEqual(['Classic', 'Modern']);
    }
  });

  for (const t of TEMPLATES) {
    describe(t.name, () => {
      const d = t.build();
      const e = estimate(S, d);
      const min = MIN[t.category]!;

      it('prices without needing engineering', () => {
        expect(e.status).toBe('ok');
        expect(e.totalUsd.gt(0)).toBe(true);
      });

      it('meets the minimum floor area and bedrooms', () => {
        expect(e.stats.floorAreaSqft).toBeGreaterThanOrEqual(min.area);
        expect(e.stats.floorAreaSqft).toBeLessThan(min.area * 1.05);
        const beds = d.stories.flatMap((s) => s.rooms).filter((r) => r.type === 'bedroom').length;
        expect(beds).toBeGreaterThanOrEqual(min.beds);
        expect(beds).toBe(t.beds);
      });

      it('has closed outside walls and a bathroom on every bedroom floor', () => {
        for (const s of d.stories) {
          expect(outlinePolygon(s)).not.toBeNull();
          if (s.rooms.some((r) => r.type === 'bedroom')) expect(s.rooms.some((r) => r.type === 'bathroom')).toBe(true);
        }
      });

      it('no wall runs through an inside stair', () => {
        for (const st of (d.stairs ?? []).filter((x) => x.from >= 0 && !x.fromGround)) {
          const r = stairGeometry(d, st).rect;
          const inset = { x0: r.x + 0.3, y0: r.y + 0.3, x1: r.x + r.w - 0.3, y1: r.y + r.h - 0.3 };
          for (const floor of [d.stories[st.from]!, d.stories[st.from + 1]!]) {
            for (const w of floor.walls) {
              // Sample along the wall; no sample may fall inside the stair.
              for (let t = 0; t <= 1; t += 0.02) {
                const x = w.a.x + (w.b.x - w.a.x) * t, y = w.a.y + (w.b.y - w.a.y) * t;
                expect(x > inset.x0 && x < inset.x1 && y > inset.y0 && y < inset.y1).toBe(false);
              }
            }
          }
        }
      });

      it('every opening fits on its wall', () => {
        for (const s of d.stories) {
          for (const o of s.openings) {
            const w = s.walls.find((x) => x.id === o.wallId)!;
            expect(o.offsetFt - o.widthFt / 2).toBeGreaterThanOrEqual(-0.01);
            expect(o.offsetFt + o.widthFt / 2).toBeLessThanOrEqual(wallLength(w) + 0.01);
          }
        }
      });
    });
  }
});
