import { describe, expect, it } from 'vitest';
import { TEMPLATES } from '../templates/catalog';
import { framingMembers } from './framing';

describe('framing view', () => {
  for (const t of TEMPLATES) {
    it(`${t.name}: studs, tracks and trusses, all finite`, () => {
      const ms = framingMembers(t.build());
      const kinds = new Set(ms.map((m) => m.kind));
      expect(kinds.has('stud')).toBe(true);
      expect(kinds.has('track')).toBe(true);
      expect(kinds.has('truss')).toBe(true);
      expect(ms.every((m) => [...m.a, ...m.b].every(Number.isFinite))).toBe(true);
      // Nothing below the ground or far above the roof.
      expect(ms.every((m) => m.a[1] >= -1 && m.b[1] < 60)).toBe(true);
    });
  }
});
