import { describe, expect, it } from 'vitest';
import { FURNITURE } from './catalog';
import { furnitureSolids } from './furniture-3d';
import { furnitureSymbol } from './furniture-symbol';
import type { FurnitureKind } from './types';

describe('furniture symbols', () => {
  for (const k of Object.keys(FURNITURE) as FurnitureKind[]) {
    it(`${k} draws inside its footprint`, () => {
      const c = FURNITURE[k];
      const parts = furnitureSymbol(k, c.w, c.d);
      expect(parts.length).toBeGreaterThan(0);
      const pts = parts.flatMap((p) =>
        p.t === 'rect' ? [[p.x, p.y], [p.x + p.w, p.y + p.h]] : p.t === 'ellipse' ? [[p.cx - p.rx, p.cy - p.ry], [p.cx + p.rx, p.cy + p.ry]] : p.t === 'line' ? [[p.x1, p.y1], [p.x2, p.y2]] : p.pts);
      for (const [u, v] of pts) {
        expect(Math.abs(u!)).toBeLessThanOrEqual(c.w / 2 + 0.01);
        expect(Math.abs(v!)).toBeLessThanOrEqual(c.d / 2 + 0.01);
      }
      const solids = furnitureSolids(k, c.w, c.d);
      expect(solids.every((s) => s.w > 0 && s.h > 0 && s.d > 0)).toBe(true);
    });
  }
});
