import { describe, expect, it } from 'vitest';
import { estimate } from '../estimator/estimate';
import { DEFAULT_SETTINGS as S } from '../estimator/settings';
import { TEMPLATES } from '../templates/catalog';
import { buildDrawingSet, ftIn } from './drawingSet';

describe('drawing set', () => {
  it('writes feet and inches like a drawing', () => {
    expect(ftIn(12.5)).toBe("12'-6\"");
    expect(ftIn(0.75)).toBe("0'-9\"");
  });

  for (const t of TEMPLATES) {
    it(`builds a full set for ${t.name}`, () => {
      const d = t.build();
      const doc = buildDrawingSet(d, S, estimate(S, d), null);
      // cover + site plan + one plan per floor + 2 elevation sheets + schedules + foundation
      const floors = d.stories.filter((s) => s.walls.length).length;
      expect(doc.getNumberOfPages()).toBe(2 + floors + 4);
      expect(doc.output('arraybuffer').byteLength).toBeGreaterThan(10000);
    });
  }
});
