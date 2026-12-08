import { describe, expect, it } from 'vitest';
import { estimate } from '../estimator/estimate';
import { DEFAULT_SETTINGS as S } from '../estimator/settings';
import { TEMPLATES } from './catalog';
import { tierPerSqft } from './tier-pricing';

describe('price tiers (Good / Better / Best)', () => {
  it('land in their ranges per sq ft on the starting designs', () => {
    const good = tierPerSqft(S, 'pleasant'), better = tierPerSqft(S, 'comfortable'), best = tierPerSqft(S, 'extensive');
    // Plain houses start inside the target band; galleries and raised houses cost more.
    expect(good.low).toBeGreaterThan(11_000); expect(good.low).toBeLessThan(15_000);
    expect(better.low).toBeGreaterThan(15_000); expect(better.low).toBeLessThan(20_000);
    expect(best.low).toBeGreaterThan(22_000); expect(best.typical).toBeLessThan(34_000);
    expect(good.typical).toBeLessThan(better.typical);
    expect(better.typical).toBeLessThan(best.typical);
  });

  it('turning an item off takes it out of the estimate', () => {
    const d = TEMPLATES[0]!.build();
    const all = estimate(S, d);
    const septic = all.sections.flatMap((s) => s.lines).find((l) => l.id === 'septic')!;
    d.specs = { ...d.specs!, exclude: ['septic'] };
    const less = estimate(S, d);
    expect(less.sections.flatMap((s) => s.lines).some((l) => l.id === 'septic')).toBe(false);
    // The builder's overhead is a percentage of the rest, so it drops a little too.
    expect(all.totalUsd.minus(less.totalUsd).toNumber()).toBeGreaterThanOrEqual(septic.materialUsd.toNumber() - 0.01);
  });

  it('Best adds builder overhead; Good does not', () => {
    const d = TEMPLATES[0]!.build();
    d.specs = { trim: 'pleasant' };
    expect(estimate(S, d).sections.flatMap((s) => s.lines).some((l) => l.id === 'overhead')).toBe(false);
    d.specs = { trim: 'extensive' };
    expect(estimate(S, d).sections.flatMap((s) => s.lines).some((l) => l.id === 'overhead')).toBe(true);
  });
});
