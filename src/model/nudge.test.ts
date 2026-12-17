import { describe, expect, it } from 'vitest';
import { TEMPLATES } from '../templates/catalog';
import { nudgeSelection } from './nudge';

describe('nudgeSelection', () => {
  it('moves furniture and keeps doors on their wall', () => {
    const d = TEMPLATES[0]!.build();
    const st = d.stories[0]!;
    const f = st.furniture[0]!;
    const x0 = f.x, y0 = f.y;
    nudgeSelection(d, 0, { kind: 'furniture', id: f.id }, 0.25, -1);
    expect(f.x).toBeCloseTo(x0 + 0.25);
    expect(f.y).toBeCloseTo(y0 - 1);
    const o = st.openings[0]!;
    nudgeSelection(d, 0, { kind: 'opening', id: o.id }, -1000, 0);
    expect(o.offsetFt).toBeCloseTo(o.widthFt / 2);
  });
});
