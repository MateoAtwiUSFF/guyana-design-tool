// Shared roof measurements used by the 3D view, the estimator and the drawings.
import type { Bounds } from './geometry';
import type { PlanSide, RoofDesign } from './types';

export const PLAN_SIDES: PlanSide[] = ['front', 'back', 'left', 'right'];

export const OPPOSITE: Record<PlanSide, PlanSide> = { front: 'back', back: 'front', left: 'right', right: 'left' };

/** Overhang on each side, feet. Only a mono-slope sets them one by one; flat roofs have none. */
export const sideOverhangs = (roof: RoofDesign): Record<PlanSide, number> => {
  if (roof.type === 'flat') return { front: 0, back: 0, left: 0, right: 0 };
  const o = roof.overhangFt;
  if (roof.type !== 'shed') return { front: o, back: o, left: o, right: o };
  const per = roof.overhangs ?? {};
  return { front: per.front ?? o, back: per.back ?? o, left: per.left ?? o, right: per.right ?? o };
};

/** A mono-slope over these bounds: which side is high, how far it slopes (span), how long the high side is, and its rise. */
export const monoSlope = (b: { width: number; depth: number }, roof: RoofDesign) => {
  const high = roof.highSide ?? 'back';
  const acrossY = high === 'front' || high === 'back';
  const span = acrossY ? b.depth : b.width;
  const length = acrossY ? b.width : b.depth;
  return { high, low: OPPOSITE[high], span, length, rise: span * (roof.pitch / 12) };
};

/**
 * A point on a mono-slope roof plane, in plan x/y with height z. `v` runs from
 * the high side (0) toward the low side (span); `u` runs along the high side.
 * `topZ` is the wall-plate height: the roof meets the low wall there.
 */
export const monoPoint = (b: Bounds, roof: RoofDesign, topZ: number) => {
  const { high, span } = monoSlope(b, roof);
  const s = roof.pitch / 12;
  const z = (v: number) => topZ + (span - v) * s;
  return (u: number, v: number, zOverride?: number) => {
    const h = zOverride ?? z(v);
    if (high === 'back') return { x: u, y: b.minY + v, z: h };
    if (high === 'front') return { x: u, y: b.maxY - v, z: h };
    if (high === 'left') return { x: b.minX + v, y: u, z: h };
    return { x: b.maxX - v, y: u, z: h };
  };
};

/** The two ends of the high side (u range) and the sides that lie at those ends. */
export const monoEnds = (b: Bounds, roof: RoofDesign): { u0: number; u1: number; end0: PlanSide; end1: PlanSide } => {
  const high = roof.highSide ?? 'back';
  return high === 'front' || high === 'back'
    ? { u0: b.minX, u1: b.maxX, end0: 'left', end1: 'right' }
    : { u0: b.minY, u1: b.maxY, end0: 'back', end1: 'front' };
};

/** Readable roof name for drawings and summaries. */
export const roofTypeName = (roof: RoofDesign): string =>
  roof.type === 'flat' ? 'Flat' : roof.type === 'hip' ? 'Hip' : roof.type === 'shed' ? 'Mono-slope' : 'Gable';
