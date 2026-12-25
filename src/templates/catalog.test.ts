import { describe, expect, it } from 'vitest';
import { estimate } from '../estimator/estimate';
import { DEFAULT_SETTINGS as S } from '../estimator/settings';
import { exposedRects, footprintPolygon, outlinePolygon, pointInPolygon, wallLength } from '../model/geometry';
import { pierPositions, stairGeometry } from '../model/levels';
import { FURNITURE } from '../model/catalog';
import { TEMPLATES } from './catalog';
import { auditDesign, doorSweep } from './plan-audit';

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

      // Doors that hit each other, a stair, a wall or furniture; stairs without a
      // clear landing; rooms, doors or stairs a person can't walk to.
      it('works as a house: no clashing doors, clear stairs, every room reachable', () => {
        expect(auditDesign(d)).toEqual([]);
      });

      it('no pier stands in a stair', () => {
        const rects = (d.stairs ?? []).filter((q) => q.from < 0).map((q) => stairGeometry(d, q).rect);
        for (const p of d.foundation === 'raised' ? pierPositions(d) : []) for (const r of rects) {
          expect(p.x > r.x + 0.1 && p.x < r.x + r.w - 0.1 && p.y > r.y + 0.1 && p.y < r.y + r.h - 0.1).toBe(false);
        }
      });

      it('every bathroom has a toilet, a basin and somewhere to wash', () => {
        for (const st of d.stories) for (const r of st.rooms.filter((q) => q.type === 'bathroom')) {
          const has = st.furniture.filter((f) => pointInPolygon(f, r.poly!)).map((f) => f.kind);
          expect(has).toContain('toilet');
          expect(has.some((k) => ['sink', 'vanity', 'doubleVanity'].includes(k))).toBe(true);
          expect(has.some((k) => ['shower', 'bathtub'].includes(k))).toBe(true);
        }
      });

      it('has closed outside walls and a bathroom on every bedroom floor', () => {
        for (const s of d.stories) {
          expect(outlinePolygon(s)).not.toBeNull();
          if (s.rooms.some((r) => r.type === 'bedroom')) expect(s.rooms.some((r) => r.type === 'bathroom')).toBe(true);
        }
      });

      it('a raised house has its main stair inside', () => {
        if (d.foundation !== 'raised') return;
        const fp = footprintPolygon(d.stories[0]!)!;
        const inside = (d.stairs ?? []).filter((st) => st.from < 0).some((st) => {
          const r = stairGeometry(d, st).rect;
          return pointInPolygon({ x: r.x + r.w / 2, y: r.y + r.h / 2 }, fp);
        });
        expect(inside).toBe(true);
      });

      it('main stairs are inside the house; only small entry steps are outside', () => {
        const fp = footprintPolygon(d.stories[0]!)!;
        for (const st of d.stairs ?? []) {
          const g = stairGeometry(d, st);
          const inside = pointInPolygon({ x: g.rect.x + g.rect.w / 2, y: g.rect.y + g.rect.h / 2 }, fp);
          // Outside: small entry steps, or a compact U-shaped front stair (no long straight runs).
          if (!inside) expect(g.top - g.bottom <= 3 || (st.shape === 'u' && Math.max(g.rect.w, g.rect.h) <= 10)).toBe(true);
        }
      });

      it('every stair arrives with clear floor in front of its top step', () => {
        for (const st of d.stairs ?? []) {
          const g = stairGeometry(d, st);
          const topFloor = d.stories[st.from + 1]!;
          const n = { x: -g.flights[0]!.dir.x, y: -g.flights[0]!.dir.y };
          const ahead = { x: st.x + n.x * 2.5, y: st.y + n.y * 2.5 };
          if (st.from < 0 && !pointInPolygon({ x: g.rect.x + g.rect.w / 2, y: g.rect.y + g.rect.h / 2 }, footprintPolygon(topFloor)!)) continue; // entry steps
          expect(pointInPolygon(ahead, footprintPolygon(topFloor)!)).toBe(true);
          for (const w of topFloor.walls) {
            for (let t = 0; t <= 1; t += 0.02) {
              const x = w.a.x + (w.b.x - w.a.x) * t, y = w.a.y + (w.b.y - w.a.y) * t;
              // No wall in the 2.5 ft landing zone straight off the top step.
              const along = (x - st.x) * n.x + (y - st.y) * n.y, across = Math.abs((x - st.x) * n.y - (y - st.y) * n.x);
              expect(along > 0.3 && along < 2.5 && across < st.widthFt / 2 - 0.2).toBe(false);
            }
          }
        }
      });

      it('no wall runs through a stair', () => {
        for (const st of d.stairs ?? []) {
          const r0 = stairGeometry(d, st).rect;
          if (st.from < 0 && !pointInPolygon({ x: r0.x + r0.w / 2, y: r0.y + r0.h / 2 }, footprintPolygon(d.stories[0]!)!)) continue;
          const r = stairGeometry(d, st).rect;
          const inset = { x0: r.x + 0.3, y0: r.y + 0.3, x1: r.x + r.w - 0.3, y1: r.y + r.h - 0.3 };
          for (const floor of [d.stories[st.from], d.stories[st.from + 1]].filter((f): f is NonNullable<typeof f> => !!f)) {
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

      it('no outside door on a raised floor opens onto a drop', () => {
        d.stories.forEach((st, si) => {
          if (si === 0 && d.foundation !== 'raised') return;
          const fp = footprintPolygon(st)!;
          for (const o of st.openings.filter((x) => x.kind === 'door')) {
            const w = st.walls.find((x) => x.id === o.wallId)!;
            if (!w.exterior) continue;
            const L = wallLength(w);
            const c = { x: w.a.x + ((w.b.x - w.a.x) * o.offsetFt) / L, y: w.a.y + ((w.b.y - w.a.y) * o.offsetFt) / L };
            const n = { x: -(w.b.y - w.a.y) / L, y: (w.b.x - w.a.x) / L };
            const probe = [1, -1].map((sg) => ({ x: c.x + n.x * sg * 1.2, y: c.y + n.y * sg * 1.2 })).find((q) => !pointInPolygon(q, fp))!;
            const onPorch = (st.porches ?? []).some((p) => probe.x > p.x && probe.x < p.x + p.w && probe.y > p.y && probe.y < p.y + p.h);
            const onStair = (d.stairs ?? []).some((x) => Math.hypot(x.x - c.x, x.y - c.y) < 3);
            const below = si > 0 ? d.stories[si - 1]! : null;
            const onDeck = !!below && below.cover?.kind === 'deck' && exposedRects(below, st).some((r) => probe.x > r.x && probe.x < r.x + r.w && probe.y > r.y && probe.y < r.y + r.h);
            expect(onPorch || onStair || onDeck).toBe(true);
          }
        });
      });

      it('furniture is clear of door swings and of other furniture', () => {
        for (const st of d.stories) {
          const box = (f: (typeof st.furniture)[number]) => {
            const c = FURNITURE[f.kind];
            const [w, dd] = f.rotation % 180 === 0 ? [f.w ?? c.w, f.d ?? c.d] : [f.d ?? c.d, f.w ?? c.w];
            return { x0: f.x - w / 2, y0: f.y - dd / 2, x1: f.x + w / 2, y1: f.y + dd / 2 };
          };
          const hit = (a: { x0: number; y0: number; x1: number; y1: number }, b: typeof a) => a.x0 < b.x1 - 0.01 && b.x0 < a.x1 - 0.01 && a.y0 < b.y1 - 0.01 && b.y0 < a.y1 - 0.01;
          const boxes = st.furniture.map(box);
          boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect(hit(a, b)).toBe(false)));
          for (const o of st.openings.filter((x) => x.kind === 'door')) {
            // The floor the door leaf really sweeps, on the side it opens to.
            const z = doorSweep(st.walls.find((x) => x.id === o.wallId)!, o);
            for (const b of boxes) expect(!!z && hit(z, b)).toBe(false);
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
