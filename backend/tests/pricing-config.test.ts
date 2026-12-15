import { describe, expect, it } from 'vitest';
import { PRICING } from '../src/config/pricing';

describe('pricing configuration', () => {
  it('matches the documented constants', () => {
    expect(PRICING.TAX_RATE).toBe(0.19);
    expect(PRICING.PITY_THRESHOLD).toBe(10);
    expect(PRICING.PITY_INACTIVITY_DAYS).toBe(5);
    expect(PRICING.PRICE_REFRESH_MS).toBe(60_000);
    expect(PRICING.PRICE_LOCK_MS).toBe(7_200_000);
    expect(PRICING.LUCK_MAX_SECONDS).toBe(3_600);
  });

  it('has valid margin tiers with weights summing to 100', () => {
    const baseTotal = PRICING.MARGIN_TIERS.reduce((sum, tier) => sum + tier.baseWeight, 0);
    const luckyTotal = PRICING.MARGIN_TIERS.reduce((sum, tier) => sum + tier.luckyWeight, 0);

    expect(baseTotal).toBe(100);
    expect(luckyTotal).toBe(100);
    for (const tier of PRICING.MARGIN_TIERS) {
      expect(tier.rate).toBeGreaterThanOrEqual(-0.2);
      expect(tier.rate).toBeLessThanOrEqual(0.5);
    }
  });
});
