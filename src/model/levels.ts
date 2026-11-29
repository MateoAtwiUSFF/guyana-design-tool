// Heights shared by the 3D view and the estimate. Feet.
import type { Design, Dir, Stair } from './types';

/** Floor system depth between stories. */
export const SLAB_FT = 0.67;
/** Floor height of a raised (elevated) house above the ground: room to stand underneath. */
export const RAISED_FT = 8.5;
/** Finished floor of a slab house above the ground (kept well above the road crown). */
export const SLAB_FLOOR_FT = 1.5;
/** Stair geometry used for drawing (pricing counts risers from settings). */
export const RISER_FT = 7.5 / 12;
export const TREAD_FT = 10 / 12;

export const storyElevation = (design: Pick<Design, 'foundation' | 'wallHeightFt'>, i: number) =>
  (design.foundation === 'raised' ? RAISED_FT : SLAB_FLOOR_FT) + i * (design.wallHeightFt + SLAB_FT);

/** Bottom and top heights of a stair. */
export const stairLevels = (design: Pick<Design, 'foundation' | 'wallHeightFt'>, s: Pick<Stair, 'from' | 'fromGround'>) =>
  s.from < 0
    ? { bottom: 0, top: storyElevation(design, 0) }
    : { bottom: s.fromGround ? 0 : storyElevation(design, s.from), top: storyElevation(design, s.from + 1) };

/** Outside stairs start at the ground. */
export const isOutsideStair = (s: Pick<Stair, 'from' | 'fromGround'>) => s.from < 0 || !!s.fromGround;

export const DIR_VEC: Record<Dir, { x: number; y: number }> = {
  n: { x: 0, y: -1 },
  s: { x: 0, y: 1 },
  e: { x: 1, y: 0 },
  w: { x: -1, y: 0 },
};

/** Risers, run length, and the plan rectangle a stair covers. */
export const stairGeometry = (design: Pick<Design, 'foundation' | 'wallHeightFt'>, s: Stair) => {
  const { bottom, top } = stairLevels(design, s);
  const risers = Math.max(1, Math.ceil((top - bottom) / RISER_FT - 1e-6));
  const run = (risers - 1) * TREAD_FT + TREAD_FT;
  const v = DIR_VEC[s.dir];
  const end = { x: s.x + v.x * run, y: s.y + v.y * run };
  const hw = s.widthFt / 2;
  const rect = {
    x: Math.min(s.x, end.x) - (v.x === 0 ? hw : 0),
    y: Math.min(s.y, end.y) - (v.y === 0 ? hw : 0),
    w: v.x === 0 ? s.widthFt : run,
    h: v.y === 0 ? s.widthFt : run,
  };
  return { bottom, top, risers, run, end, rect };
};
