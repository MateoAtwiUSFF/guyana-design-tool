import { describe, expect, it } from 'vitest';
import { estimate } from '../estimator/estimate';
import { DEFAULT_SETTINGS as S } from '../estimator/settings';
import { TEMPLATES } from '../templates/catalog';
import { applySimpleRules, findFaces } from './faces';
import { framingMembers } from './framing';
import { isKneeWall, wallHeightOf } from './geometry';
import type { Wall } from './types';

describe('knee walls', () => {
  it('stand at their own height, below the floor height', () => {
    const w: Wall = { id: 'k', a: { x: 0, y: 0 }, b: { x: 6, y: 0 }, exterior: false, heightFt: 3.5 };
    expect(isKneeWall(w, 9)).toBe(true);
    expect(wallHeightOf(w, 9)).toBe(3.5);
    expect(wallHeightOf({ ...w, exterior: true }, 9)).toBe(9);
    expect(wallHeightOf({ ...w, heightFt: undefined }, 9)).toBe(9);
  });

  it('never close off a room and stay inside walls', () => {
    const ring: Wall[] = [
      { id: '1', a: { x: 0, y: 0 }, b: { x: 10, y: 0 }, exterior: false, heightFt: 3 },
      { id: '2', a: { x: 10, y: 0 }, b: { x: 10, y: 10 }, exterior: false, heightFt: 3 },
      { id: '3', a: { x: 10, y: 10 }, b: { x: 0, y: 10 }, exterior: false, heightFt: 3 },
      { id: '4', a: { x: 0, y: 10 }, b: { x: 0, y: 0 }, exterior: false, heightFt: 3 },
    ];
    expect(findFaces(ring)).toHaveLength(0);
    const st = applySimpleRules({ id: 's', walls: ring, openings: [], rooms: [], furniture: [] } as never);
    expect(st.walls.every((w) => !w.exterior)).toBe(true);
  });

  it('take shorter studs, less wall board and a lower frame', () => {
    const d = TEMPLATES[0]!.build();
    const st = d.stories[0]!;
    const inside = st.walls.find((w) => !w.exterior && !st.openings.some((o) => o.wallId === w.id))
      ?? st.walls.find((w) => !w.exterior)!;
    st.openings = st.openings.filter((o) => o.wallId !== inside.id);
    const before = estimate(S, d);
    const tallest = (ms: ReturnType<typeof framingMembers>) => Math.max(...ms.filter((m) => m.kind === 'stud').map((m) => Math.abs(m.b[1] - m.a[1])));
    inside.heightFt = 3.5;
    const after = estimate(S, d);
    expect(before.status === 'ok' && after.status === 'ok' && after.totalUsd.lt(before.totalUsd)).toBe(true);
    // The knee wall's studs are 3.5 ft; the frame still has full-height studs elsewhere.
    const studs = framingMembers(d).filter((m) => m.kind === 'stud');
    expect(studs.some((m) => Math.abs(Math.abs(m.b[1] - m.a[1]) - 3.5) < 0.01)).toBe(true);
    expect(tallest(framingMembers(d))).toBeGreaterThan(8);
  });
});
