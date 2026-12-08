// Typical price per sq ft for each price tier, measured on the starting
// designs with the current settings (so admin price changes show up here).
import type { TrimTier } from '../estimator/catalog';
import { estimate } from '../estimator/estimate';
import type { Settings } from '../estimator/settings';
import { TEMPLATES } from './catalog';

interface TierPrice { low: number; high: number; typical: number }
const cache = new WeakMap<Settings, Map<TrimTier, TierPrice>>();

/** GYD per sq ft across the starting designs: lowest, highest and the median. */
export const tierPerSqft = (settings: Settings, tier: TrimTier): TierPrice => {
  let byTier = cache.get(settings);
  if (!byTier) {
    byTier = new Map();
    cache.set(settings, byTier);
  }
  const hit = byTier.get(tier);
  if (hit) return hit;
  const vals = TEMPLATES.map((t) => {
    const d = t.build();
    d.specs = { ...d.specs, trim: tier };
    const e = estimate(settings, d);
    return e.status === 'ok' && e.stats.floorAreaSqft > 0
      ? e.totalUsd.mul(settings.currency.gydPerUsd).div(e.stats.floorAreaSqft).toNumber()
      : NaN;
  })
    .filter(Number.isFinite)
    .sort((a, b) => a - b);
  const out = vals.length
    ? { low: vals[0]!, high: vals[vals.length - 1]!, typical: vals[Math.floor(vals.length / 2)]! }
    : { low: 0, high: 0, typical: 0 };
  byTier.set(tier, out);
  return out;
};

const k = (n: number) => `${Math.round(n / 500) / 2}k`;

/** e.g. "From G$12.5k / sq ft": the lowest of the starting designs (plain houses; galleries add more). */
export const tierRange = (settings: Settings, tier: TrimTier): string => {
  const { low } = tierPerSqft(settings, tier);
  return low ? `From G$${k(low)} / sq ft` : '—';
};

/** Admin view: lowest–highest across the starting designs. */
export const tierSpread = (settings: Settings, tier: TrimTier): string => {
  const { low, high, typical } = tierPerSqft(settings, tier);
  return low ? `G$${k(low)}–${k(high)} (typical ${k(typical)})` : '—';
};
